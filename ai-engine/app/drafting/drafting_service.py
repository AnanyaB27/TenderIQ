import json
import os
import logging
from typing import List, Dict, Any, Optional
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import text
from app.embeddings.embedding_client import EmbeddingClient
import google.generativeai as genai

logger = logging.getLogger(__name__)

class DraftingService:
    def __init__(self, db_session: AsyncSession):
        self.db = db_session
        self.embedding_client = EmbeddingClient()

    async def generate_draft(
        self, 
        document_id: str, 
        draft_type: str, 
        org_profile_text: str, 
        evaluation_summary: str
    ) -> Dict[str, Any]:
        
        # 1. Generate semantic query using embed_batch
        query_text = f"requirements eligibility scope {draft_type}"
        query_emb_list = await self.embedding_client.embed_batch([query_text])
        query_emb = query_emb_list[0]
        emb_str = f"[{','.join(map(str, query_emb))}]"

        # 2. Retrieve most relevant chunks with dynamic vector casting
        retrieval_sql = text("""
            SELECT content, page_number, section_title 
            FROM tender_document_chunks 
            WHERE tender_document_id = :doc_id 
            ORDER BY CAST(embedding AS vector) <=> CAST(:q_emb AS vector) 
            LIMIT 8
        """)
        
        result = await self.db.execute(retrieval_sql, {"doc_id": document_id, "q_emb": emb_str})
        chunks = result.fetchall()
        
        tender_context = ""
        for idx, row in enumerate(chunks):
            tender_context += f"[Source {idx+1}: Page {row[1]}, Section: {row[2] or 'General'}]\n{row[0]}\n\n"

        # 3. Authenticate with Gemini
        api_key = os.environ.get("GOOGLE_API_KEY", "").strip()
        if not api_key:
            return self._error_response("GOOGLE_API_KEY is missing. Cannot perform drafting.")
        
        genai.configure(api_key=api_key)

        # 4. Anti-Hallucination & PLAIN TEXT Prompt
        prompt = f"""
        You are a highly professional AI bid drafting assistant.
        Your task is to draft a "{draft_type}" section for a government tender response.
        
        RULES:
        1. You must use the provided Organization Profile and Tender Context.
        2. DO NOT invent prices, financial figures, company names, or past project specifics.
        3. INTENT TO COMPLY: For standard administrative documents (e.g., GST certificates, IT Returns, Audited Balance Sheets, standard Annexure forms), assume the bidder intends to provide them. Output "Complied" or "Will be submitted" instead of a placeholder.
        4. ONLY use the exact placeholder [USER INPUT REQUIRED] for missing core business metrics (e.g., if a specific past project value is required but missing) or the bidder's specific Legal Name/Address.
        5. FORMATTING CRITICAL: DO NOT use any Markdown symbols (no asterisks **, no hashes #, no backticks). Generate clean, readable plain text. Use ALL CAPS for section headers and standard line breaks for paragraphs. DO NOT generate Markdown tables (no pipe | characters). If you need to present tabular data, a matrix, or a checklist, convert it into a simple numbered or bulleted list.
        6. Output ONLY a valid JSON object matching the schema below. Do not include markdown like ```json.

        SCHEMA:
        {{
            "draft": "<The NO detailed drafted markdown or plain punctuation. tables text with>",
            "used_sources": ["<List 'Page 4, General' e.g., of sources used,>"],
            "missing_information": ["<List from inputs missing of required the user>"],
            "warnings": ["<Any compliance drafting or warnings>"]
        }}

        ORGANIZATION PROFILE:
        {org_profile_text}

        EVALUATION SUMMARY:
        {evaluation_summary}

        TENDER CONTEXT:
        {tender_context}
        """

        # 5. Prioritize stable, currently active Gemini models for drafting
        models_to_try = [
            'gemini-3.5-flash-lite',
            'gemini-3.8-flash',
            'gemini-3.6-flash'
        ]
        
        response = None
        for model_name in models_to_try:
            try:
                model = genai.GenerativeModel(model_name)
                response = model.generate_content(prompt)
                logger.info(f"Drafting Model {model_name} succeeded.")
                break
            except Exception as e:
                logger.warning(f"Drafting Model {model_name} failed: {e}")
                continue
                
        if not response:
            return self._error_response("All Gemini drafting models failed or timed out (504). Please try again.")

        try:
            resp_text = response.text.strip()
            if resp_text.startswith("```json"):
                resp_text = resp_text[7:-3].strip()
            elif resp_text.startswith("```"):
                resp_text = resp_text[3:-3].strip()
                
            parsed_draft = json.loads(resp_text)
            
            # Ensure draft text is never empty to satisfy PostgreSQL NOT NULL constraint
            final_content = parsed_draft.get("draft", "").strip()
            if not final_content:
                final_content = "The AI generated an empty draft. Please try again."
            
            return {
                "status": "SUCCESS",
                "draft": final_content,
                "usedSources": parsed_draft.get("used_sources", []),
                "missingInformation": parsed_draft.get("missing_information", []),
                "warnings": parsed_draft.get("warnings", [])
            }
        except Exception as e:
            logger.error(f"Drafting generation failed: {e}")
            return self._error_response(f"Generation failed to parse: {str(e)}")

    def _error_response(self, error_msg: str) -> Dict[str, Any]:
        return {
            "status": "FAILED",
            "draft": f"Draft generation failed: {error_msg}\n\nPlease click 'Generate Draft' again.",
            "usedSources": [],
            "missingInformation": ["Generation failed due to AI API error."],
            "warnings": [error_msg]
        }