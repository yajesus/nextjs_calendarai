import { NextResponse } from "next/server";
import { supabase } from "../../../lib/supabaseClient";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> | { id: string } }
) {
  try {
    // Check if Supabase is configured
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
      console.error("❌ Supabase environment variables not configured");
      return NextResponse.json(
        { error: "Database not configured. Please check environment variables." },
        { status: 500 }
      );
    }

    // Handle both async and sync params (Next.js 15+ uses async params)
    const resolvedParams = params instanceof Promise ? await params : params;
    const { id } = resolvedParams;
    
    if (!id) {
      return NextResponse.json(
        { error: "Appointment ID is required" },
        { status: 400 }
      );
    }

    const body = await request.json();
    console.log("📝 PATCH request received:", { id, body });

    // Validate required fields
    const updateData: any = {};
    if (body.status !== undefined) updateData.status = body.status;
    if (body.appointment_time !== undefined) {
      // Ensure appointment_time is a valid ISO string

      console.log("body appointment",body.appointment_time)
      const date = new Date(body.appointment_time);
      if (isNaN(date.getTime())) {
        return NextResponse.json(
          { error: "Invalid appointment_time format. Expected ISO date string." },
          { status: 400 }
        );
      }
      updateData.appointment_time = date.toISOString();
    }

    if (Object.keys(updateData).length === 0) {
      return NextResponse.json(
        { error: "No valid fields to update" },
        { status: 400 }
      );
    }

    console.log("🔄 Updating appointment with:", updateData);

    // Try both string and number ID formats (Supabase may use either)
    // Since the database uses SERIAL (integer), we should use the numeric ID
    const idNum = parseInt(id, 10);
    
    if (isNaN(idNum)) {
      console.error("❌ Invalid ID format:", id);
      return NextResponse.json(
        { error: `Invalid appointment ID format: ${id}. Expected a number.` },
        { status: 400 }
      );
    }

    console.log("🔍 Using numeric ID:", idNum, "(original string:", id, ")");

    // First, check if the appointment exists
    const { data: existingAppointment, error: checkError } = await supabase
      .from("appointments")
      .select("id, patient_name, status")
      .eq("id", idNum)
      .maybeSingle();

    if (checkError) {
      console.error("❌ Error checking appointment:", checkError);
      return NextResponse.json(
        { error: checkError.message },
        { status: 500 }
      );
    }

    if (!existingAppointment) {
      console.error("❌ Appointment not found with ID:", idNum);
      // Let's also check what IDs actually exist in the database
      const { data: allAppointments } = await supabase
        .from("appointments")
        .select("id")
        .limit(10);
      console.log("📋 Available appointment IDs:", allAppointments?.map(a => a.id));
      return NextResponse.json(
        { error: `Appointment with ID ${idNum} not found` },
        { status: 404 }
      );
    }

    console.log("✅ Appointment found:", existingAppointment);

    // Now update the appointment
    const { data, error } = await supabase
      .from("appointments")
      .update(updateData)
      .eq("id", idNum)
      .select()
      .maybeSingle(); // Use maybeSingle() instead of single() to avoid error when no rows

    if (error) {
      console.error("❌ Supabase error updating appointment:", error);
      console.error("Error details:", JSON.stringify(error, null, 2));
      return NextResponse.json(
        { error: error.message, details: error },
        { status: 500 }
      );
    }

    if (!data) {
      console.error("❌ No data returned from update (update may have failed)");
      return NextResponse.json(
        { error: "Update failed - no rows were updated" },
        { status: 500 }
      );
    }

    console.log("✅ Appointment updated successfully:", data);
    return NextResponse.json(data, { status: 200 });
  } catch (err: any) {
    console.error("⚠️ Unexpected server error:", err);
    console.error("Error stack:", err.stack);
    return NextResponse.json(
      { error: "Server error", message: err.message },
      { status: 500 }
    );
  }
}

