import { NextResponse } from "next/server";
import { supabase } from "../../lib/supabaseClient";

export async function GET() {
  try {
    const { data, error } = await supabase.from("appointments").select("*");

    if (error) {
      console.error("❌ Error fetching appointments:", error.message);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json(data, { status: 200 });
  } catch (err: any) {
    console.error("⚠️ Unexpected server error:", err.message);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
