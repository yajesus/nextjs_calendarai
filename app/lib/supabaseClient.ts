import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

// ✅ Validate environment variables
if (!supabaseUrl || !supabaseAnonKey) {
  console.error("❌ Missing Supabase environment variables!");
} else {
  console.log("🌐 Supabase environment variables loaded.");
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

// ✅ Optional: perform lightweight test query on load
(async () => {
  try {
    const { error } = await supabase.from("appointments").select("id").limit(1);
    if (error) {
      console.error("❌ Supabase connection test failed:", error.message);
    } else {
      console.log("✅ Supabase connected successfully!");
    }
  } catch (err: any) {
    console.error("⚠️ Supabase initialization error:", err.message);
  }
})();
