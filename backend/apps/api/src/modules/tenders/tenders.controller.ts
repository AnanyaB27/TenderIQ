import {
  BadRequestException,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Request } from 'express';
import { JwtAuthGuard } from '../../../../../libs/common/guards/jwt-auth.guard';
import { OrganizationMembershipGuard } from '../../../../../libs/common/guards/organization-membership.guard';
import { TendersService } from './tenders.service';
import { GetTendersDto } from './dto/get-tenders.dto';

// Define explicit types to avoid 'any'
interface MulterFile {
  fieldname: string;
  originalname: string;
  encoding: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

interface UploadTenderRequest extends Request {
  body: {
    organizationId?: string;
    title?: string;
  };
  user?: {
    userId?: string;
  };
}

@UseGuards(JwtAuthGuard, OrganizationMembershipGuard)
@Controller('tenders')
export class TendersController {
  constructor(private readonly tendersService: TendersService) {}

  @Get()
  getTenders(
    @Query() query: GetTendersDto,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.tendersService.findAll({
      ...query,
      organizationId,
    });
  }

  @Get(':id')
  getTenderById(
    @Param('id') id: string,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.tendersService.findOneForOrganization(
      id,
      organizationId,
    );
  }

  @Post('upload')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 15 * 1024 * 1024 },
      fileFilter: (_req, file, callback) => {
        const isPdf =
          file.mimetype === 'application/pdf' ||
          file.originalname.toLowerCase().endsWith('.pdf');

        if (!isPdf) {
          callback(
            new BadRequestException('Only PDF files are supported.'),
            false,
          );
          return;
        }

        callback(null, true);
      },
    }),
  )
  async uploadTender(
    @UploadedFile() file: MulterFile,
    @Req() req: UploadTenderRequest
  ) {
    const organizationId = req.body?.organizationId;
    const title = req.body?.title;
    const userId = req.user?.userId || '';

    if (!file) {
      throw new BadRequestException('A PDF file is required.');
    }

    if (!organizationId) {
      throw new BadRequestException('organizationId is required.');
    }

    const result = await this.tendersService.uploadCustomTender(
      organizationId,
      userId,
      file,
      title,
    );

    const documentId = result.documentId || result.document?.id || null;

    return {
      ...result,
      id: result.id,
      tenderId: result.id,
      documentId,
      document: documentId
        ? {
            ...(result.document || {}),
            id: documentId,
          }
        : null,
    };
  }

  @Delete(':id')
  deleteTender(
    @Param('id') id: string,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.tendersService.remove(id, organizationId);
  }
}