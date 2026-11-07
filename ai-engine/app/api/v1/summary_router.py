import os
import logging
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import text
import google.generativeai as genai

from app.db.session import get_session

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/internal/tenders", tags=["summary"])

@router.get("/{tender_id}/summary")
async def get_summary(tender_id: str, db: AsyncSession = Depends(get_session)) -> dict:
    try:
        # 1. Safely fetch the extracted text using parameterized raw SQL
        # We check both the tender_documents and tenders table for a match using standard schema names
        query = text("""
            SELECT "extractedText" FROM tender_documents 
            WHERE id = :tender_id OR "tenderId" = :tender_id 
            LIMIT 1
        """)
        result = await db.execute(query, {"tender_id": tender_id})
        row = result.fetchone()

        extracted_text = ""
        if row and row[0]:
            extracted_text = row[0]
        else:
            # Fallback to the tenders table description if no document exists yet
            tender_query = text('SELECT description FROM tenders WHERE id = :tender_id LIMIT 1')
            tender_res = await db.execute(tender_query, {"tender_id": tender_id})
            t_row = tender_res.fetchone()
            if not t_row or not t_row[0]:
                raise HTTPException(status_code=404, detail="No extractable text or description found for this tender.")
            extracted_text = t_row[0]

        if len(extracted_text.strip()) < 50:
            raise HTTPException(status_code=400, detail="Insufficient text length to generate a meaningful summary.")

        # 2. Configure Gemini and formulate the extraction prompt
        api_key = os.environ.get("GEMINI_API_KEY")
        if not api_key:
            raise HTTPException(status_code=500, detail="GEMINI_API_KEY is not configured in the AI engine environment.")

        genai.configure(api_key=api_key)
        
        # We use flash for summarization tasks as it is exceptionally fast and cost-effective
        model = genai.GenerativeModel("gemini-1.5-flash")

        # Limit text context to safely fit within token windows (~60,000 chars)
        safe_context = extracted_text[:60000]

        prompt = f"""
        You are an expert procurement analyst. Analyze the following government tender or RFP document text and provide a concise, highly structured executive summary for a bidding organization.

        Extract and clearly label the following information. If a piece of information is missing, state "Not specified in the provided text."
        - Tender Title
        - Issuing Authority
        - Scope of Work (Brief 2-3 sentence overview)
        - EMD (Earnest Money Deposit) / Tender Fee Requirements
        - Key Deadlines (Submission, Opening)
        - Primary Eligibility Criteria (Financial or Technical)

        Document Text:
        {safe_context}
        """

        # 3. Generate the response asynchronously
        response = await model.generate_content_async(prompt)

        return {
            "tenderId": tender_id,
            "status": "success",
            "summary": response.text
        }

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Summary Generation Error for {tender_id}: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Failed to generate summary: {str(e)}")