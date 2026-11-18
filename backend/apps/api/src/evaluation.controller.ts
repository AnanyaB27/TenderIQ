import { 
  Controller, 
  Post, 
  Get, 
  Delete, 
  Param, 
  Body, 
  UploadedFile, 
  UseInterceptors, 
  InternalServerErrorException, 
  BadRequestException, 
  PayloadTooLargeException,
  NotFoundException,
  UnprocessableEntityException,
  UseGuards,
  Query
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { DataSource } from 'typeorm';

import { TenderEntity, TenderType } from '../../../libs/database/entities/tender/tender.entity';
import { PipelineItemEntity } from '../../../libs/database/entities/pipeline/pipeline-item.entity';
import { OrganizationEntity } from '../../../libs/database/entities/identity/organization.entity';
import { TenderDocumentEntity } from '../../../libs/database/entities/tender/tender-document.entity';
import { TenderEvaluationEntity } from '../../../libs/database/entities/ai/tender-evaluation.entity';
import { MsmeProfileEntity } from '../../../libs/database/entities/identity/msme-profile.entity';
import { MsmeCertificationEntity } from '../../../libs/database/entities/identity/msme-certification.entity';
import { TenderDraftEntity } from '../../../libs/database/entities/tender/tender-draft.entity';

import { AiGatewayService } from './modules/ai/ai-gateway.service';
import { JwtAuthGuard } from '../../../libs/common/guards/jwt-auth.guard';
import { OrganizationMembershipGuard } from '../../../libs/common/guards/organization-membership.guard';

export interface MulterFile {
  fieldname: string;
  originalname: string;
  encoding: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

interface EvaluatePayload {
  documentId: string;
  dynamicContext?: string;
}

interface GenerateDraftPayload {
  documentId: string;
  draftType: string;
}

interface RuleResult {
  rule_id: string;
  requirement_type: string;
  status: 'PASS' | 'FAIL' | 'UNKNOWN';
  requirement_text: string;
  organization_value: string;
  reason: string;
  is_mandatory: boolean;
  evidence: Record<string, unknown>[];
}

interface RiskFlag {
  category: string;
  severity: 'INFO' | 'LOW' | 'MEDIUM' | 'HIGH';
  title: string;
  explanation: string;
}

interface LiveTenderItem {
  referenceNumber: string;
  title: string;
  issuingAuthority: string;
  estimatedValue?: number;
  description?: string;
  procurementCategory?: string;
}

interface PipelineBody {
  tenderId?: string;
}

interface AiEvaluationResponse {
  ruleResults?: RuleResult[];
  rule_results?: RuleResult[];
  evidenceCoverage?: number;
  evidence_coverage?: number;
  matchScore?: number;
  match_score?: number;
  eligibilityStatus?: string;
  eligibility_status?: string;
  summary?: string;
  gaps?: string[];
  recommendations?: string[];
}

@UseGuards(JwtAuthGuard, OrganizationMembershipGuard)
@Controller('organizations/:orgId')
export class EvaluationController {
  constructor(
    private readonly dataSource: DataSource,
    private readonly aiGatewayService: AiGatewayService
  ) {}

  private isUuid(value: string): boolean {
    return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
  }

  private async resolveTenderId(tenderId: string, orgId: string): Promise<string> {
    if (!tenderId?.trim()) {
      throw new BadRequestException('A tender identifier is required.');
    }

    const tenderRepo = this.dataSource.getRepository(TenderEntity);
    let tender: TenderEntity | null = null;

    if (this.isUuid(tenderId)) {
      tender = await tenderRepo.findOne({ where: { id: tenderId } });
    } else {
      tender = await tenderRepo.findOne({
        where: [
          { referenceNumber: tenderId },
          { documentUrl: tenderId },
          { title: tenderId },
        ],
      });
    }

    if (!tender || !tender.isActive) {
      throw new NotFoundException('Tender not found.');
    }

    const isPublic =
      tender.tenderType === TenderType.OPEN ||
      tender.tenderType === TenderType.GLOBAL;
    const isPrivate =
      tender.tenderType === TenderType.LIMITED ||
      tender.tenderType === TenderType.SINGLE;
    const belongsToOrganization = tender.organizationId === orgId;

    if (!isPublic && !(isPrivate && belongsToOrganization)) {
      throw new NotFoundException('Tender not found.');
    }

    return tender.id;
  }

  private async resolveDocumentId(orgId: string, documentId?: string): Promise<string> {
    if (!documentId?.trim()) {
      throw new BadRequestException('documentId is required. Select or upload a processed tender document first.');
    }

    const docRepo = this.dataSource.getRepository(TenderDocumentEntity);

    if (this.isUuid(documentId)) {
      const document = await docRepo.findOne({
        where: { id: documentId, organizationId: orgId },
      });
      if (document) return document.id;
      throw new NotFoundException('Tender document not found for this organization.');
    }

    const document = await docRepo.findOne({
      where: { fileName: documentId, organizationId: orgId },
    });

    if (!document) {
      throw new NotFoundException(`Tender document '${documentId}' was not found for this organization.`);
    }

    return document.id;
  }

  @Post('tenders/:tenderId/evaluate')
  async evaluateTender(
    @Param('orgId') orgId: string, 
    @Param('tenderId') tenderId: string,
    @Body() payload: EvaluatePayload
  ) {
    const actualTenderId = await this.resolveTenderId(tenderId, orgId);
    const resolvedDocId = await this.resolveDocumentId(orgId, payload?.documentId);

    const orgRepo = this.dataSource.getRepository(OrganizationEntity);
    const org = await orgRepo.findOne({ where: { id: orgId } });
    if (!org) throw new NotFoundException(`Organization with ID ${orgId} not found.`);

    const docRepo = this.dataSource.getRepository(TenderDocumentEntity);
    const doc = await docRepo.findOne({ where: { id: resolvedDocId, organizationId: orgId } });
    if (!doc) throw new NotFoundException(`Tender document not found for this organization.`);

    const profileRepo = this.dataSource.getRepository(MsmeProfileEntity);
    const msmeProfile = await profileRepo.findOne({ where: { organizationId: orgId } });
    
    const certRepo = this.dataSource.getRepository(MsmeCertificationEntity);
    const certs = await certRepo.find({ where: { organizationId: orgId } });

    let orgCapabilitiesText = payload.dynamicContext;
    let turnover = 0;
    let experience = 0;
    let hasCertifications = false;
    let hasLocations = false;

    if (!orgCapabilitiesText) {
      if (msmeProfile) {
        hasCertifications = certs.length > 0;
        const certNames = hasCertifications 
          ? certs.map((c: MsmeCertificationEntity) => (c as unknown as Record<string, unknown>).name || (c as unknown as Record<string, unknown>).certificationName || (c as unknown as Record<string, unknown>).title || 'Certified').join(', ') 
          : 'None';
        
        const rawLocations = msmeProfile.operatingLocations || [];
        const locations = Array.isArray(rawLocations) ? rawLocations.join(', ') : rawLocations;
        hasLocations = locations && locations.length > 0;
        
        const rawCapabilities = msmeProfile.coreCapabilities || [];
        const capabilities = Array.isArray(rawCapabilities) ? rawCapabilities.join(', ') : rawCapabilities;
        
        turnover = msmeProfile.annualTurnover ?? 0;
        experience = msmeProfile.yearsOfExperience ?? 0;
        
        orgCapabilitiesText = `
Organization Factual Profile:
- Annual Turnover: ${turnover} INR Crores
- Years of Experience: ${experience} years
- Operating Locations: ${locations || 'Not specified'}
- Active Certifications: ${certNames}
- Core Capabilities: ${capabilities || 'Not specified'}
`;
      } else {
        orgCapabilitiesText = "Organization profile not fully configured. Defaulting to empty capabilities.";
      }
    }

    let evaluationResult: AiEvaluationResponse;

    try {
      evaluationResult = (await this.aiGatewayService.evaluateTenderMatch(orgId, {
        document_id: doc.id,
        org_profile_text: orgCapabilitiesText.trim()
      })) as unknown as AiEvaluationResponse;
    } catch (error: unknown) {
      const err = error as Error;
      if (err.message?.includes('422') || err.message?.includes('DOCUMENT_NOT_PROCESSED') || err.message?.includes('Unprocessable')) {
        throw new UnprocessableEntityException('Tender Document has not been fully processed (chunked and embedded) yet.');
      }
      throw new InternalServerErrorException(`AI Engine Evaluation Failed: ${err.message}`);
    }

    const ruleResults: RuleResult[] = evaluationResult?.ruleResults || evaluationResult?.rule_results || [];
    const evidenceCoverage: number = evaluationResult?.evidenceCoverage ?? evaluationResult?.evidence_coverage ?? 100.0;
    
    const riskFlags: RiskFlag[] = [];
    const reasons: string[] = [];

    if (doc.extractionStatus !== 'READY') {
      riskFlags.push({
        category: 'DOCUMENT_QUALITY',
        severity: 'HIGH',
        title: 'Document Processing Incomplete',
        explanation: `Document status is ${doc.extractionStatus}. Evaluation results may lack full context.`
      });
    }

    const mandatoryFails = ruleResults.filter(r => r.status === 'FAIL' && r.is_mandatory).length;
    if (mandatoryFails > 0) {
      riskFlags.push({
        category: 'ELIGIBILITY_GAPS',
        severity: 'HIGH',
        title: 'Mandatory Requirement Failure',
        explanation: `${mandatoryFails} mandatory requirement(s) failed compliance verification.`
      });
    }

    const unknownCount = ruleResults.filter(r => r.status === 'UNKNOWN').length;
    if (unknownCount > 0) {
      riskFlags.push({
        category: 'UNKNOWN_REQUIREMENTS',
        severity: 'MEDIUM',
        title: 'Unverified Requirements',
        explanation: `${unknownCount} requirement(s) returned UNKNOWN status due to insufficient matching evidence.`
      });
    }

    reasons.push(`Evidence coverage stands at ${evidenceCoverage.toFixed(1)}%.`);
    if (evidenceCoverage < 50.0) {
      riskFlags.push({
        category: 'EVIDENCE_COVERAGE',
        severity: 'HIGH',
        title: 'Low Evidence Coverage',
        explanation: 'Less than half of the evaluated requirements are supported by validated document excerpts.'
      });
    }

    const requiresTurnover = ruleResults.some(r => (r.requirement_type || '').toUpperCase().includes('TURNOVER'));
    const requiresExperience = ruleResults.some(r => (r.requirement_type || '').toUpperCase().includes('EXPERIENCE'));
    const requiresCertification = ruleResults.some(r => (r.requirement_type || '').toUpperCase().includes('CERTIFICATION'));
    const requiresLocation = ruleResults.some(r => (r.requirement_type || '').toUpperCase().includes('LOCATION'));

    const profileGaps: string[] = [];
    if (requiresTurnover && turnover <= 0) profileGaps.push('Turnover');
    if (requiresExperience && experience <= 0) profileGaps.push('Experience');
    if (requiresCertification && !hasCertifications) profileGaps.push('Certifications');
    if (requiresLocation && !hasLocations) profileGaps.push('Locations');

    if (profileGaps.length > 0) {
      riskFlags.push({
        category: 'PROFILE_COMPLETENESS',
        severity: 'MEDIUM',
        title: 'Missing Required Profile Data',
        explanation: `The tender requires ${profileGaps.join(', ')}, but this information is missing from your MSME profile.`
      });
    }

    let confidenceLevel: 'HIGH' | 'MEDIUM' | 'LOW' | 'UNAVAILABLE' = 'LOW';
    
    if (doc.extractionStatus !== 'READY' || evidenceCoverage < 30.0 || ruleResults.length === 0) {
      confidenceLevel = 'UNAVAILABLE';
      reasons.push("Insufficient processed evidence to establish a reliable evaluation confidence.");
    } else if (evidenceCoverage >= 80.0 && unknownCount === 0 && mandatoryFails === 0 && profileGaps.length === 0) {
      confidenceLevel = 'HIGH';
      reasons.push("Strong evidence coverage with zero unknown requirements, no mandatory failures, and a complete profile.");
    } else if (evidenceCoverage >= 50.0 && mandatoryFails === 0) {
      confidenceLevel = 'MEDIUM';
      reasons.push("Moderate evidence coverage with some unverified requirements or profile gaps.");
    } else {
      confidenceLevel = 'LOW';
      reasons.push("Significant evidence gaps, unverified rules, missing relevant profile data, or mandatory requirement failures detected.");
    }

    const confidenceMetadata = {
      level: confidenceLevel,
      reasons: reasons
    };

    try {
      const evalRepo = this.dataSource.getRepository(TenderEvaluationEntity);
      let evaluation = await evalRepo.findOne({ 
        where: { organizationId: orgId, tenderId: actualTenderId, documentId: doc.id } 
      });

      if (!evaluation) {
        evaluation = evalRepo.create({
          organizationId: orgId,
          tenderId: actualTenderId,
          documentId: doc.id,
        });
      }

      evaluation.matchScore = evaluationResult.matchScore || evaluationResult.match_score || 0;
      evaluation.eligibilityStatus = evaluationResult.eligibilityStatus || evaluationResult.eligibility_status || 'Unknown';
      evaluation.evidenceCoverage = evidenceCoverage;
      evaluation.summary = evaluationResult.summary || 'No summary generated.';
      evaluation.gaps = evaluationResult.gaps || [];
      evaluation.recommendations = evaluationResult.recommendations || [];
      evaluation.ruleResults = ruleResults as object[];
      
      // Update extended properties
      evaluation = Object.assign(evaluation, { confidenceMetadata, riskFlags });

      await evalRepo.save(evaluation);
    } catch (error: unknown) {
      const err = error as Error;
      console.error(`Database persistence failed: ${err.message}`);
      throw new InternalServerErrorException(`Failed to save evaluation results: ${err.message}`);
    }

    return {
      tenderId: actualTenderId,
      organizationId: orgId,
      documentId: doc.id,
      matchScore: evaluationResult.matchScore || evaluationResult.match_score || 0,
      eligibilityStatus: evaluationResult.eligibilityStatus || evaluationResult.eligibility_status || 'Unknown',
      evidenceCoverage: evidenceCoverage,
      summary: evaluationResult.summary || 'No summary provided by AI.',
      gaps: evaluationResult.gaps || [],
      recommendations: evaluationResult.recommendations || [],
      ruleResults: ruleResults,
      confidence: confidenceMetadata,
      riskFlags: riskFlags
    };
  }

  @Get('tenders/:tenderId/evaluation')
  async getPersistedEvaluation(
    @Param('orgId') orgId: string,
    @Param('tenderId') tenderId: string,
    @Query('documentId') documentId?: string
  ) {
    const actualTenderId = await this.resolveTenderId(tenderId, orgId);
    const resolvedDocId = await this.resolveDocumentId(orgId, documentId);

    try {
      const evalRepo = this.dataSource.getRepository(TenderEvaluationEntity);
      
      const evaluation = await evalRepo.findOne({
        where: { organizationId: orgId, tenderId: actualTenderId, documentId: resolvedDocId },
        order: { updatedAt: 'DESC' }
      });

      if (!evaluation) {
        throw new NotFoundException('No evaluation record found for this tender.');
      }

      const evalData = evaluation as TenderEvaluationEntity & { confidenceMetadata?: { level: string, reasons: string[] }, riskFlags?: RiskFlag[] };
      const confidencePayload = evalData.confidenceMetadata || {
        level: evaluation.evidenceCoverage >= 80 ? 'HIGH' : evaluation.evidenceCoverage >= 50 ? 'MEDIUM' : 'LOW',
        reasons: [`Evidence coverage is ${evaluation.evidenceCoverage.toFixed(1)}%.`]
      };

      return {
        tenderId: evaluation.tenderId,
        organizationId: evaluation.organizationId,
        documentId: evaluation.documentId,
        matchScore: evaluation.matchScore,
        eligibilityStatus: evaluation.eligibilityStatus,
        evidenceCoverage: evaluation.evidenceCoverage,
        summary: evaluation.summary,
        gaps: evaluation.gaps,
        recommendations: evaluation.recommendations,
        ruleResults: evaluation.ruleResults,
        confidence: confidencePayload,
        riskFlags: evalData.riskFlags || []
      };
    } catch (error: unknown) {
      const err = error as Error;
      if (err.name === 'EntityMetadataNotFoundError') {
        throw new NotFoundException('Evaluation records are unavailable in database.');
      }
      throw error;
    }
  }

  @Post('tenders/:tenderId/drafts')
  async generateOrUpdateDraft(
    @Param('orgId') orgId: string,
    @Param('tenderId') tenderId: string,
    @Body() payload: GenerateDraftPayload
  ) {
    const actualTenderId = await this.resolveTenderId(tenderId, orgId);
    const resolvedDocId = await this.resolveDocumentId(orgId, payload.documentId);

    if (!payload.draftType) {
      throw new BadRequestException('draftType is required.');
    }

    const docRepo = this.dataSource.getRepository(TenderDocumentEntity);
    const doc = await docRepo.findOne({ where: { id: resolvedDocId, organizationId: orgId } });
    if (!doc) throw new NotFoundException('Document not found or access denied.');

    const profileRepo = this.dataSource.getRepository(MsmeProfileEntity);
    const msmeProfile = await profileRepo.findOne({ where: { organizationId: orgId } });
    
    let orgProfileText = "Organization profile not fully configured.";
    if (msmeProfile) {
      const turnover = msmeProfile.annualTurnover ?? 0;
      const experience = msmeProfile.yearsOfExperience ?? 0;
      const rawCapabilities = msmeProfile.coreCapabilities || [];
      const capabilities = Array.isArray(rawCapabilities) ? rawCapabilities.join(', ') : (rawCapabilities || 'Not specified');
      
      orgProfileText = `Turnover: ${turnover} Cr | Experience: ${experience} Yrs | Capabilities: ${capabilities}`;
    }

    let evalSummary = 'No AI evaluation available.';
    try {
      const evalRepo = this.dataSource.getRepository(TenderEvaluationEntity);
      const evaluation = await evalRepo.findOne({ where: { organizationId: orgId, tenderId: actualTenderId, documentId: doc.id } });
      if (evaluation && evaluation.summary) evalSummary = evaluation.summary;
    } catch (e) {
      console.warn("Skipped DB evaluation fetch due to metadata error.");
    }

    try {
      const response = await fetch('http://localhost:8000/internal/drafts/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          document_id: doc.id,
          draft_type: payload.draftType,
          org_profile_text: orgProfileText,
          evaluation_summary: evalSummary
        })
      });

      if (!response.ok) throw new Error(`FastAPI Error: ${response.status}`);
      const aiResponse = await response.json();

      if (aiResponse.status === 'FAILED') {
        throw new InternalServerErrorException('AI Engine failed to generate draft.');
      }

      const draftRepo = this.dataSource.getRepository(TenderDraftEntity);
      let draftRecord = await draftRepo.findOne({
        where: { organizationId: orgId, tenderId: actualTenderId, documentId: doc.id, draftType: payload.draftType }
      });

      if (!draftRecord) {
        draftRecord = draftRepo.create({
          organizationId: orgId,
          tenderId: actualTenderId,
          documentId: doc.id,
          draftType: payload.draftType
        });
      }

      draftRecord.content = aiResponse.draft;
      draftRecord.usedSources = aiResponse.usedSources;
      draftRecord.missingInformation = aiResponse.missingInformation;
      draftRecord.warnings = aiResponse.warnings;

      await draftRepo.save(draftRecord);
      return draftRecord;

    } catch (error) {
      console.error('Draft generation error:', error);
      throw new InternalServerErrorException('Failed to generate or save bid draft.');
    }
  }

  @Get('tenders/:tenderId/drafts')
  async getDrafts(
    @Param('orgId') orgId: string,
    @Param('tenderId') tenderId: string,
    @Query('documentId') documentId: string
  ) {
    const actualTenderId = await this.resolveTenderId(tenderId, orgId);
    const resolvedDocId = await this.resolveDocumentId(orgId, documentId);

    const draftRepo = this.dataSource.getRepository(TenderDraftEntity);
    return await draftRepo.find({
      where: { organizationId: orgId, tenderId: actualTenderId, documentId: resolvedDocId },
      order: { updatedAt: 'DESC' }
    });
  }

  @Post('documents/extract')
  @UseInterceptors(FileInterceptor('file'))
  async extractDocument(
    @Param('orgId') orgId: string, 
    @UploadedFile() file: MulterFile
  ) {
    if (!file) throw new BadRequestException('No file uploaded');
    if (file.mimetype !== 'application/pdf') throw new BadRequestException('Unsupported file type. Only PDF is allowed.');
    if (file.size > 15 * 1024 * 1024) throw new PayloadTooLargeException('File size exceeds the 15MB limit.');

    const docRepo = this.dataSource.getRepository(TenderDocumentEntity);

    let newDoc = docRepo.create({
      organizationId: orgId,
      fileName: file.originalname,
      fileType: file.mimetype,
      fileSize: file.size,
      extractionStatus: 'PROCESSING',
    } as Partial<TenderDocumentEntity>);
    newDoc = await docRepo.save(newDoc);

    try {
      const aiResponse = await this.aiGatewayService.extractDocumentText(
          newDoc.id, 
          file.buffer, 
          file.mimetype, 
          file.originalname
      ) as { 
        status: string; 
        extracted_text?: string; 
        page_count?: number; 
        summary?: string; 
        metadata?: object 
      };

      newDoc.extractionStatus = aiResponse.status === 'SUCCESS' ? 'READY' : 'FAILED';
      if (aiResponse.status === 'NO_EXTRACTABLE_TEXT') {
          newDoc.extractionStatus = 'NO_EXTRACTABLE_TEXT';
      }
      
      newDoc.extractedText = aiResponse.extracted_text || null;
      newDoc.pageCount = aiResponse.page_count || 0;
      
      newDoc = Object.assign(newDoc, { documentSummary: aiResponse.summary, extractedMetadata: aiResponse.metadata });
      
      await docRepo.save(newDoc);

      const savedDoc = newDoc as TenderDocumentEntity & { documentSummary?: string, extractedMetadata?: object };
      return {
        id: newDoc.id,
        filename: newDoc.fileName,
        status: newDoc.extractionStatus,
        pageCount: newDoc.pageCount,
        documentSummary: savedDoc.documentSummary,
        metadata: savedDoc.extractedMetadata
      };
    } catch (error) {
      newDoc.extractionStatus = 'FAILED';
      await docRepo.save(newDoc);
      throw error;
    }
  }

  @Get('tenders/sync-live')
  async syncLiveTenders() {
    try {
      const response = await fetch('http://localhost:8000/internal/tenders/live-feed');
      if (!response.ok) {
        throw new Error(`Failed to fetch from Python ingestion engine: ${response.status}`);
      }
      
      const liveItems: LiveTenderItem[] = await response.json();
      const tenderRepo = this.dataSource.getRepository(TenderEntity);
      
      let inserted = 0;
      let updated = 0;
      let failed = 0;

      for (const item of liveItems) {
        try {
          if (!item.referenceNumber || !item.title) {
            failed++;
            continue;
          }

          const existing = await tenderRepo.findOne({ where: { referenceNumber: item.referenceNumber } });
          
          if (existing) {
            tenderRepo.merge(existing, {
              title: item.title,
              issuingAuthority: item.issuingAuthority,
              estimatedValue: item.estimatedValue || existing.estimatedValue,
              description: item.description,
            });
            await tenderRepo.save(existing);
            updated++;
          } else {
            const newTender = tenderRepo.create({
              referenceNumber: item.referenceNumber,
              title: item.title,
              issuingAuthority: item.issuingAuthority,
              estimatedValue: item.estimatedValue,
              procurementCategory: item.procurementCategory,
              description: item.description,
            } as Partial<TenderEntity>);
            await tenderRepo.save(newTender);
            inserted++;
          }
        } catch (dbErr) {
          console.error(`Failed to upsert tender ${item.referenceNumber}:`, dbErr);
          failed++;
        }
      }

      return { 
        success: true, 
        stats: {
          fetched: liveItems.length,
          inserted,
          updated,
          failed
        }
      };
    } catch (error) {
      console.error('Tender Sync Error:', error);
      throw new InternalServerErrorException('Live tender synchronization failed');
    }
  }

  @Post(['pipeline/:tenderId', 'pipeline'])
  async saveToPipeline(
    @Param('orgId') orgId: string,
    @Param('tenderId') paramTenderId?: string,
    @Body() body?: PipelineBody
  ) {
    const rawTenderId = paramTenderId || body?.tenderId;
    if (!rawTenderId) {
      throw new BadRequestException('tenderId is required to save to pipeline.');
    }

    const actualTenderId = await this.resolveTenderId(rawTenderId, orgId);
    const pipelineRepo = this.dataSource.getRepository(PipelineItemEntity);
    
    const existing = await pipelineRepo.findOne({ where: { tenderId: actualTenderId, organizationId: orgId } });
    if (existing) {
      return existing; 
    }

    const newItem = pipelineRepo.create({
      organizationId: orgId,
      tenderId: actualTenderId,
      status: 'Drafting',
    } as Partial<PipelineItemEntity>);

    return await pipelineRepo.save(newItem);
  }

  @Get('pipeline')
  async getPipeline(@Param('orgId') orgId: string) {
    const pipelineRepo = this.dataSource.getRepository(PipelineItemEntity);
    const tenderRepo = this.dataSource.getRepository(TenderEntity);
    
    const pipelineItems = await pipelineRepo.find({ where: { organizationId: orgId } });
    
    const enrichedItems = await Promise.all(
      pipelineItems.map(async (item) => {
        const tender = await tenderRepo.findOne({ where: { id: item.tenderId } });
        return {
          ...item,
          tenderTitle: tender?.title || 'Untitled Tender',
          issuingAuthority: tender?.issuingAuthority || 'Government Authority',
          estimatedValue: tender?.estimatedValue || 0,
        };
      })
    );

    return enrichedItems;
  }

  @Delete('pipeline/:id')
  async deleteFromPipeline(@Param('orgId') orgId: string, @Param('id') id: string) {
    const pipelineRepo = this.dataSource.getRepository(PipelineItemEntity);
    
    const item = await pipelineRepo.findOne({ where: { id, organizationId: orgId } });
    if (!item) {
      throw new NotFoundException('Pipeline item not found for this organization.');
    }

    await pipelineRepo.delete(id);
    return { success: true };
  }
}