import { GoogleGenAI, Type } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export interface ParsedSet {
  exerciseName: string;
  weight: number;
  reps: number;
  subSets?: { weight: number; reps: number }[];
  method?: string;
  comment?: string;
}

export async function parseVoiceInput(text: string): Promise<ParsedSet | null> {
  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: `Parse the following workout log voice input into a JSON object.
      Input: "${text}"
      
      The output should be a JSON object with:
      - exerciseName: string
      - weight: number (in kg)
      - reps: number
      - subSets: array of { weight: number, reps: number } (optional, for drop sets or cluster sets)
      - method: string (optional, e.g. "drop-1", "drop-2", "drop-3", "cluster", "warm-up"). 
        Use "drop-N" where N is the number of subSets if it's a drop set.
      - comment: string (optional)
      
      Example 1: "bench press 100kg 5 reps drop to 80kg 8 reps" 
      Output: { "exerciseName": "bench press", "weight": 100, "reps": 5, "subSets": [{ "weight": 80, "reps": 8 }], "method": "drop-1" }
      
      Example 2: "squat 140kg 3 reps triple drop to 120 100 then 80"
      Output: { "exerciseName": "squat", "weight": 140, "reps": 3, "subSets": [{ "weight": 120, "reps": 3 }, { "weight": 100, "reps": 3 }, { "weight": 80, "reps": 3 }], "method": "drop-3" }
      
      If the input doesn't contain enough information, return null.`,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            exerciseName: { type: Type.STRING },
            weight: { type: Type.NUMBER },
            reps: { type: Type.NUMBER },
            subSets: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  weight: { type: Type.NUMBER },
                  reps: { type: Type.NUMBER }
                },
                required: ["weight", "reps"]
              }
            },
            method: { type: Type.STRING },
            comment: { type: Type.STRING }
          },
          required: ["exerciseName", "weight", "reps"]
        }
      }
    });

    if (!response.text) return null;
    return JSON.parse(response.text) as ParsedSet;
  } catch (error) {
    console.error("Error parsing voice input:", error);
    return null;
  }
}

export class VoiceLogger {
  private recognition: any;
  private isListening: boolean = false;

  constructor(onResult: (text: string) => void) {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognition) {
      this.recognition = new SpeechRecognition();
      this.recognition.continuous = false;
      this.recognition.interimResults = false;
      this.recognition.lang = 'en-US';

      this.recognition.onresult = (event: any) => {
        const text = event.results[0][0].transcript;
        onResult(text);
      };

      this.recognition.onend = () => {
        this.isListening = false;
      };
    }
  }

  start() {
    if (this.recognition && !this.isListening) {
      this.recognition.start();
      this.isListening = true;
    }
  }

  stop() {
    if (this.recognition && this.isListening) {
      this.recognition.stop();
      this.isListening = false;
    }
  }
}
