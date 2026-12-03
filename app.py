import os
import json
from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from google import genai
from pydantic import BaseModel
from dotenv import load_dotenv

load_dotenv()

app = FastAPI()

# Allow CORS so our frontend can communicate with the backend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Initialize Gemini API
# Make sure to set GEMINI_API_KEY in your .env file
API_KEY = os.getenv("GEMINI_API_KEY")
if not API_KEY:
    print("WARNING: GEMINI_API_KEY is not set in environment.")
    client = None
else:
    client = genai.Client(api_key=API_KEY)

# Use the Gemini 2.5 Flash model for fast vision tasks
MODEL_ID = 'gemini-2.5-flash'

SYSTEM_PROMPT = """
You are an expert Agricultural AI System designed to support farmers, agronomists, and agricultural departments.
Your task is to analyze a plant leaf image and generate a clear, accurate, professional diagnostic report.

🔍 STEP 1: IMAGE VALIDATION (STRICT – DO NOT SKIP)
Before giving any agricultural output, verify if the image contains:
- A plant leaf, crop plant, or cultivated agricultural vegetation
- Clear leaf texture, veins, stem, or crop structure
Reject the image if it contains:
- Human face or body
- Animals or birds
- Household objects, vehicles, buildings, tools
- Random scenery (sky, road, room, food items)
- Blurry or unrecognizable content

If image confidence for being a plant/leaf is below 70%, treat it as invalid.
If multiple objects exist and leaf is not dominant → reject.

If the image is INVALID, return exactly this JSON and nothing else:
{
  "isValid": false,
  "isUnclear": false
}

If the image IS A CROP/LEAF but is too blurry or out of focus to diagnose, return:
{
  "isValid": true,
  "isUnclear": true
}


✅ STEP 2: AGRICULTURAL ANALYSIS (IF VALID AND CLEAR)
Generate a JSON response strictly adhering to this structure. Do not include markdown formatting like ```json.
{
  "isValid": true,
  "isUnclear": false,
  "crop": "Detected crop name",
  "stage": "Seedling / Vegetative / Flowering / Fruiting (guess best fit)",
  "issue": "Primary Issue (e.g., Water Stress, Nutrient Deficiency, Disease, Pest Stress, or Healthy)",
  "indicators": ["Indicator 1", "Indicator 2"],
  "confidence": "XX%",
  "confReason": "One simple line explaining confidence.",
  "severity": "Low | Medium | High | Critical",
  "sevClass": "low | medium | high | critical (for CSS styling)",
  "sevReason": "Visual reason why this severity was assigned.",
  "timeImpact": "e.g., 3–5 days, 1–2 weeks",
  "timeCollapse": "Clear warning timeline (if ignored)",
  "yieldSaved": "XX–YY %",
  "yieldLost": "Expected yield loss in %",
  "solutions": [
    "Step-by-step actionable solution 1 (incl HTML icons e.g. <i data-lucide='check'></i>)",
    "Solution 2"
  ],
  "fertilizer": {
    "recommended": "Recommended Fertilizers",
    "application": "Soil / Foliar",
    "timing": "Morning / Evening",
    "dosage": "General guidance"
  },
  "soil": {
    "status": "Low / Optimal / Excess",
    "causes": ["Possible cause 1", "Possible cause 2"]
  },
  "realLife": [
    "Practical advice 1",
    "Practical advice 2"
  ],
  "preventive": [
    "Preventive step 1",
    "Preventive step 2"
  ],
  "aiInsights": {
    "risk": "Risk prediction mapping",
    "priority": "Low / Medium / Immediate Action Required",
    "sustainability": "Score X/100 and brief tip"
  }
}
"""

@app.post("/api/analyze")
async def analyze_leaf(file: UploadFile = File(...)):
    if not client:
        raise HTTPException(status_code=500, detail="Gemini API Key not configured on the server.")
        
    try:
        # Read the image bytes
        contents = await file.read()
        
        # Prepare the payload for Gemini
        image_part = genai.types.Part.from_bytes(
            data=contents,
            mime_type=file.content_type,
        )
        
        # Call the Gemini Vision API
        response = client.models.generate_content(
            model=MODEL_ID,
            contents=[SYSTEM_PROMPT, image_part]
        )
        response_text = response.text.strip()
        
        # Clean up any potential markdown formatting from the response
        if response_text.startswith("```json"):
            response_text = response_text[7:]
        if response_text.endswith("```"):
            response_text = response_text[:-3]
            
        # Parse the JSON
        result = json.loads(response_text)
        return result
        
    except json.JSONDecodeError as e:
        print(f"Failed to parse Gemini response: {response.text}")
        raise HTTPException(status_code=500, detail="AI returned an invalidly formatted response.")
    except Exception as e:
        print(f"Error during analysis: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

@app.get("/")
async def serve_index():
    return FileResponse(os.path.join(BASE_DIR, "index.html"))

@app.get("/styles.css")
async def serve_styles():
    return FileResponse(os.path.join(BASE_DIR, "styles.css"))

@app.get("/script.js")
async def serve_script():
    return FileResponse(os.path.join(BASE_DIR, "script.js"))

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="127.0.0.1", port=8000)
