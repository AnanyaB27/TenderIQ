import pytest
import json
from unittest.mock import AsyncMock, patch, MagicMock
from app.matching.match_service import MatchService, DocumentNotProcessedError

@pytest.mark.asyncio
async def test_evaluate_tender_no_chunks():
    # Setup mock DB: execute is async, but fetchall is synchronous
    mock_result = MagicMock()
    mock_result.fetchall.return_value = []
    
    mock_db = AsyncMock()
    mock_db.execute.return_value = mock_result

    service = MatchService(db=mock_db)

    # Mock EmbeddingClient to avoid real API calls during tests
    with patch('app.matching.match_service.EmbeddingClient') as MockClient:
        mock_emb_instance = MockClient.return_value
        mock_emb_instance.embed_batch = AsyncMock(return_value=[[0.1] * 768])

        with pytest.raises(DocumentNotProcessedError, match="Tender Document has not been fully processed"):
            await service.evaluate_tender(document_id="doc_123", org_profile_text="Turnover: 5Cr")

@pytest.mark.asyncio
@patch.dict('os.environ', {'GOOGLE_API_KEY': 'fake_test_key'})
async def test_evaluate_tender_success():
    # Setup mock DB with a synchronous fetchall returning valid chunks
    mock_result = MagicMock()
    mock_result.fetchall.return_value = [
        ("chunk_1", 1, "General", "Requirement: 5Cr Turnover"),
        ("chunk_2", 2, "Technical", "ISO 9001 required")
    ]
    
    mock_db = AsyncMock()
    mock_db.execute.return_value = mock_result

    service = MatchService(db=mock_db)

    # Expected valid JSON response from Gemini
    mock_ai_json = {
        "matchScore": 85,
        "eligibilityStatus": "ELIGIBLE",
        "summary": "Good fit based on turnover.",
        "gaps": [],
        "recommendations": [],
        "ruleResults": [
            {
                "ruleId": "r1",
                "requirementType": "TURNOVER",
                "status": "PASS",
                "requirementText": "5Cr Turnover",
                "organizationValue": "10Cr",
                "reason": "Exceeds minimum turnover.",
                "isMandatory": True,
                "evidence": [{"chunkIndex": "0", "excerpt": "Requirement: 5Cr Turnover"}]
            }
        ]
    }

    with patch('app.matching.match_service.EmbeddingClient') as MockEmbClient, \
         patch('app.matching.match_service.genai.GenerativeModel') as MockModel:

        # Mock successful embedding generation
        mock_emb_instance = MockEmbClient.return_value
        mock_emb_instance.embed_batch = AsyncMock(return_value=[[0.1] * 768])

        # Mock successful Gemini API response
        mock_model_instance = MockModel.return_value
        mock_response = MagicMock()
        mock_response.text = json.dumps(mock_ai_json)
        mock_model_instance.generate_content.return_value = mock_response

        # Execute evaluation
        result = await service.evaluate_tender(document_id="doc_123", org_profile_text="Turnover: 10Cr")

        # Verify core math and status
        assert result["match_score"] == 85
        assert result["eligibility_status"] == "ELIGIBLE"
        assert len(result["rule_results"]) == 1
        
        # Verify evidence hydration mapped the correct chunk ID and page number from the DB mock
        assert result["rule_results"][0]["evidence"][0]["chunk_id"] == "chunk_1"
        assert result["rule_results"][0]["evidence"][0]["page_start"] == 1

@pytest.mark.asyncio
@patch.dict('os.environ', {'GOOGLE_API_KEY': 'fake_test_key'})
async def test_evaluate_tender_invalid_json():
    # Setup mock DB
    mock_result = MagicMock()
    mock_result.fetchall.return_value = [
        ("chunk_1", 1, "General", "Requirement: 5Cr Turnover")
    ]
    
    mock_db = AsyncMock()
    mock_db.execute.return_value = mock_result
    
    service = MatchService(db=mock_db)

    with patch('app.matching.match_service.EmbeddingClient') as MockEmbClient, \
         patch('app.matching.match_service.genai.GenerativeModel') as MockModel:

        mock_emb_instance = MockEmbClient.return_value
        mock_emb_instance.embed_batch = AsyncMock(return_value=[[0.1] * 768])

        # Force Gemini to hallucinate and return raw text instead of JSON
        mock_model_instance = MockModel.return_value
        mock_response = MagicMock()
        mock_response.text = "Based on my analysis, the company is a good fit."
        mock_model_instance.generate_content.return_value = mock_response

        # The service should catch the JSONDecodeError and raise a controlled ValueError
        with pytest.raises(ValueError, match="AI produced invalid JSON"):
            await service.evaluate_tender(document_id="doc_123", org_profile_text="Turnover: 10Cr")