import { NextRequest, NextResponse } from "next/server";
import { extractPreferredCountriesFromText, extractSkillsFromText } from "@/lib/cvMatcher";

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get("file");

    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
    }

    const filename = file.name || "cv.txt";
    const lower = filename.toLowerCase();
    let text = "";

    if (lower.endsWith(".pdf")) {
      const { extractText } = await import("unpdf");
      const buffer = new Uint8Array(await file.arrayBuffer());
      const result = await extractText(buffer, { mergePages: true });
      text = Array.isArray(result.text) ? result.text.join("\n") : String(result.text ?? "");
    } else {
      text = await file.text();
    }

    const cleanText = text.replace(/\s+/g, " ").trim().slice(0, 15000);
    if (!cleanText) {
      return NextResponse.json(
        { error: "Could not extract readable text from this file. Try pasting your CV text." },
        { status: 422 }
      );
    }

    return NextResponse.json({
      filename,
      text: cleanText,
      skills: extractSkillsFromText(cleanText),
      countries: extractPreferredCountriesFromText(cleanText),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to parse CV" },
      { status: 500 }
    );
  }
}
