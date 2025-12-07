import { NextResponse } from "next/server";
import { hasOpenAIKey } from "../../lib/openaiCheck";

type Message = {
  role: "assistant" | "user";
  content: string;
};

type Appointment = {
  id: number;
  patient_name: string;
  appointment_time: string;
  status: string;
};

export async function POST(request: Request) {
  try {
    const { messages, appointment } = await request.json();
    const hasOpenAI = hasOpenAIKey();
    const openaiApiKey = process.env.OPENAI_API_KEY;
    console.log("🔍 OpenAI API Key configured:", hasOpenAI);
    
    // Get the last user message for date extraction if needed
    const lastUserMessage = messages.filter((m: Message) => m.role === "user").pop()?.content || "";
    console.log("💬 Last user message:", lastUserMessage);

    let aiResponse = "";
    let shouldUpdate = false;
    let updateData: { status?: string; appointment_time?: string } = {};

    // If OpenAI API key is available, use it as the primary conversation handler
    if (hasOpenAI && openaiApiKey) {
      try {
        const currentDate = new Date().toISOString();
        const appointmentDate = new Date(appointment.appointment_time);
        
        const openaiResponse = await fetch("https://api.openai.com/v1/chat/completions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${openaiApiKey}`,
          },
          body: JSON.stringify({
            model: "gpt-4o-mini",
            messages: [
              {
                role: "system",
                content: `You are a friendly and professional appointment reminder assistant calling ${appointment.patient_name} about their appointment.

Current appointment details:
- Patient: ${appointment.patient_name}
- Scheduled time: ${appointmentDate.toLocaleString()}
- Current status: ${appointment.status}
- Current date/time: ${new Date().toLocaleString()}

Your role:
1. Have a natural, conversational dialogue with the patient
2. Confirm if they can attend the appointment
3. Help reschedule if needed
4. Handle cancellations politely

CRITICAL: You MUST respond with a valid JSON object in this exact format:
{
  "message": "Your conversational response to the patient",
  "action": "confirm|reschedule|cancel|none",
  "newAppointmentTime": "ISO_DATE_STRING_OR_NULL",
  "status": "confirmed|cancelled|pending"
}

Rules:
- "message" should be your natural, conversational response
- If patient confirms → action: "confirm", status: "confirmed"
- If patient wants to reschedule → action: "reschedule", status: "confirmed", newAppointmentTime: ISO string (REQUIRED)
- If patient cancels → action: "cancel", status: "cancelled"
- If just chatting → action: "none", status: "pending", newAppointmentTime: null

For rescheduling, you MUST extract the new date/time from the patient's message and convert it to ISO 8601 format (YYYY-MM-DDTHH:mm:ss.sssZ).
Examples:
- "tomorrow at 2pm" → calculate tomorrow's date at 14:00
- "next Monday at 10am" → calculate next Monday at 10:00
- "December 25th at 3pm" → 2024-12-25T15:00:00.000Z (adjust year if needed)
- "in 3 days at 11am" → current date + 3 days at 11:00

IMPORTANT: When rescheduling, newAppointmentTime MUST be a valid ISO 8601 string. If you cannot determine the exact date/time, set action to "none" and ask the patient for clarification.
Current date context: ${currentDate}
Current appointment time: ${appointmentDate.toISOString()}`,
              },
              ...messages.map((m: Message) => ({
                role: m.role,
                content: m.content,
              })),
            ],
            temperature: 0.7,
            max_tokens: 300,
            response_format: { type: "json_object" },
          }),
        });

        if (openaiResponse.ok) {
          const openaiData = await openaiResponse.json();
          const aiMessage = openaiData.choices[0]?.message?.content;
          
          if (aiMessage) {
            try {
              // Parse JSON response
              const parsed = JSON.parse(aiMessage);
              console.log("📦 Parsed OpenAI response:", parsed);
              
              // Extract the conversational message
              if (parsed.message) {
                aiResponse = parsed.message;
              } else {
                // Fallback if message field is missing
                aiResponse = typeof parsed === 'string' ? parsed : JSON.stringify(parsed);
              }

              // Extract action data
              if (parsed.action && parsed.action !== "none") {
                shouldUpdate = true;
                
                if (parsed.action === "confirm" || parsed.status === "confirmed") {
                  updateData.status = "confirmed";
                } else if (parsed.action === "reschedule") {
                  console.log("🔄 Reschedule action detected");
                  console.log("📋 Parsed newAppointmentTime:", parsed.newAppointmentTime);
                  console.log("💬 Last user message:", lastUserMessage);
                  
                  let newDate: Date | null = null;
                  
                  // First, try to use the AI's structured response
                  if (parsed.newAppointmentTime) {
                    console.log("📅 AI provided newAppointmentTime:", parsed.newAppointmentTime);
                    newDate = new Date(parsed.newAppointmentTime);
                    if (isNaN(newDate.getTime())) {
                      console.error("❌ Invalid date format from AI:", parsed.newAppointmentTime);
                      newDate = null;
                    } else {
                      console.log("✅ Valid date from AI:", newDate.toISOString());
                    }
                  }
                  
                  // If AI didn't provide a valid date, extract from user's last message
                  if (!newDate || isNaN(newDate.getTime())) {
                    console.log("🔍 Extracting date from user's message:", lastUserMessage);
                    newDate = extractDateFromMessage(lastUserMessage, appointment.appointment_time);
                    if (newDate && !isNaN(newDate.getTime())) {
                      console.log("✅ Extracted date from user message:", newDate.toISOString());
                    } else {
                      console.log("❌ Could not extract from user message, trying AI message");
                      // Last resort: try AI's response message
                      newDate = extractDateFromMessage(parsed.message || aiMessage, appointment.appointment_time);
                      if (newDate && !isNaN(newDate.getTime())) {
                        console.log("✅ Extracted date from AI message:", newDate.toISOString());
                      }
                    }
                  }
                  
                  if (newDate && !isNaN(newDate.getTime())) {
                    // Ensure the date is valid and in the future
                    const now = new Date();
                    if (newDate < now) {
                      console.warn("⚠️ Rescheduled date is in the past, adjusting to current time + 1 hour");
                      newDate = new Date(now);
                      newDate.setHours(now.getHours() + 1);
                    }
                    updateData.appointment_time = newDate.toISOString();
                    updateData.status = "confirmed";
                    console.log("✅ Final rescheduled date to save:", newDate.toISOString());
                    console.log("✅ Update data:", updateData);
                  } else {
                    console.error("❌ Could not extract valid date from any source");
                    shouldUpdate = false;
                  }
                } else if (parsed.action === "cancel" || parsed.status === "cancelled") {
                  updateData.status = "cancelled";
                }
                
                // Override with explicit status if provided
                if (parsed.status && parsed.action !== "none") {
                  updateData.status = parsed.status;
                }
                
                console.log("✅ Update data determined:", { shouldUpdate, updateData });
              } else {
                console.log("ℹ️ No action needed (action: none)");
              }
            } catch (parseError: any) {
              console.error("❌ JSON parse error:", parseError);
              // If JSON parsing fails, treat the whole response as the message
              aiResponse = aiMessage;
              
              // Try to extract intent from the text as fallback
              const lowerResponse = aiMessage.toLowerCase();
              if (lowerResponse.includes("confirmed") || lowerResponse.includes("i've confirmed") || lowerResponse.includes("confirmed your")) {
                shouldUpdate = true;
                updateData.status = "confirmed";
              } else if (lowerResponse.includes("rescheduled") || lowerResponse.includes("i've rescheduled")) {
                const extractedDate = extractDateFromAIResponse(aiMessage, appointment.appointment_time);
                if (extractedDate) {
                  shouldUpdate = true;
                  updateData.appointment_time = extractedDate.toISOString();
                  updateData.status = "confirmed";
                }
              } else if (lowerResponse.includes("cancelled") || lowerResponse.includes("canceled")) {
                shouldUpdate = true;
                updateData.status = "cancelled";
              }
            }
          }
        } else {
          // If OpenAI request fails, fall back to rule-based
          const errorData = await openaiResponse.json().catch(() => ({}));
          console.error("❌ OpenAI API error:", errorData);
          throw new Error("OpenAI API request failed");
        }
      } catch (openaiError) {
        console.error("OpenAI API error, using fallback:", openaiError);
        // Fall back to rule-based response
        const fallback = getRuleBasedResponse(messages, appointment);
        aiResponse = fallback.response;
        shouldUpdate = fallback.shouldUpdate;
        updateData = fallback.updateData;
      }
    } else {
      // Use rule-based fallback when OpenAI is not available
      const fallback = getRuleBasedResponse(messages, appointment);
      aiResponse = fallback.response;
      shouldUpdate = fallback.shouldUpdate;
      updateData = fallback.updateData;
    }

    return NextResponse.json({
      message: aiResponse,
      shouldUpdate,
      updateData: shouldUpdate ? updateData : undefined,
    });
  } catch (err: any) {
    console.error("⚠️ Unexpected server error:", err.message);
    return NextResponse.json(
      { error: "Server error", message: "I'm sorry, I'm having trouble processing your request. Could you please try again?" },
      { status: 500 }
    );
  }
}

// Rule-based fallback function
function getRuleBasedResponse(
  messages: Message[],
  appointment: Appointment
): {
  response: string;
  shouldUpdate: boolean;
  updateData: { status?: string; appointment_time?: string };
} {
  const lastUserMessageObj = messages[messages.length - 1];
  const lastUserMessage = lastUserMessageObj?.content || "";
  const lowerMessage = lastUserMessage.toLowerCase();
  
  console.log("🔄 Rule-based response - last user message:", lastUserMessage);
  
  let response = "";
  let shouldUpdate = false;
  let updateData: { status?: string; appointment_time?: string } = {};

  // Check for reschedule intent - look for date patterns or reschedule keywords
  const hasRescheduleIntent = lowerMessage.includes("reschedule") || 
                              lowerMessage.includes("change time") || 
                              lowerMessage.includes("different time") ||
                              lowerMessage.includes("make the date") ||
                              /(january|february|march|april|may|june|july|august|september|october|november|december)/i.test(lastUserMessage) ||
                              /\d{1,2}\/\d{1,2}\/\d{4}|\d{4}-\d{2}-\d{2}/.test(lastUserMessage) ||
                              lowerMessage.includes("tomorrow") ||
                              lowerMessage.includes("next week");

  if (hasRescheduleIntent) {
    console.log("🔍 Detected reschedule intent, extracting date...");
    const newDate = extractDateFromMessage(lastUserMessage, appointment.appointment_time);
    if (newDate && !isNaN(newDate.getTime())) {
      response = `Perfect! I've rescheduled your appointment to ${newDate.toLocaleDateString()} at ${newDate.toLocaleTimeString()}. Is this time convenient for you?`;
      shouldUpdate = true;
      updateData.appointment_time = newDate.toISOString();
      updateData.status = "confirmed";
      console.log("✅ Rule-based: Rescheduled to", newDate.toISOString());
    } else {
      response = `I'd be happy to help you reschedule. What date and time would work better for you? Please provide a date and time, and I'll update your appointment. For example: "December 13th, 2025 at 1:51 PM" or "tomorrow at 10 AM".`;
      shouldUpdate = false;
    }
  } else if (lowerMessage.includes("confirm") || lowerMessage.includes("yes") || lowerMessage.includes("i'll be there") || lowerMessage.includes("sure") || lowerMessage.includes("okay")) {
    response = `Great! I've confirmed your appointment for ${new Date(appointment.appointment_time).toLocaleDateString()} at ${new Date(appointment.appointment_time).toLocaleTimeString()}. We'll see you then! Is there anything else I can help you with?`;
    shouldUpdate = true;
    updateData.status = "confirmed";
  } else if (lowerMessage.includes("cancel") || lowerMessage.includes("can't make it") || lowerMessage.includes("won't be able")) {
    response = `I understand. Would you like to reschedule your appointment, or should I cancel it for you?`;
    shouldUpdate = false;
  } else if (lowerMessage.includes("thank") || lowerMessage.includes("thanks")) {
    response = `You're welcome! Have a great day, and we'll see you at your appointment. Goodbye!`;
    shouldUpdate = false;
  } else {
    response = `I understand. To help you better, could you please let me know if you'd like to:\n1. Confirm your appointment\n2. Reschedule to a different time\n3. Cancel your appointment\n\nWhich option would you prefer?`;
    shouldUpdate = false;
  }

  return { response, shouldUpdate, updateData };
}

// Enhanced date extraction from AI responses
function extractDateFromAIResponse(message: string, currentAppointmentTime: string): Date | null {
  // Try to find ISO date strings first
  const isoMatch = message.match(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
  if (isoMatch) {
    const date = new Date(isoMatch[0]);
    if (!isNaN(date.getTime())) return date;
  }

  // Fall back to the existing extractDateFromMessage function
  return extractDateFromMessage(message.toLowerCase(), currentAppointmentTime);
}

// Enhanced function to extract date from message
function extractDateFromMessage(message: string, currentAppointmentTime: string): Date | null {
  const lowerMessage = message.toLowerCase();
  const now = new Date();
  const currentAppt = new Date(currentAppointmentTime);

  console.log("🔍 extractDateFromMessage called with:", message);

  // Pattern 1: "December 13th, 2025 at 1:51 PM" or "December 13, 2025 at 1:51 PM"
  const monthDayYearPattern = /(january|february|march|april|may|june|july|august|september|october|november|december)\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\s+at\s+(\d{1,2}):(\d{2})\s*(am|pm)/i;
  const monthDayYearMatch = message.match(monthDayYearPattern);
  if (monthDayYearMatch) {
    const monthNames = ["january", "february", "march", "april", "may", "june", 
                        "july", "august", "september", "october", "november", "december"];
    const monthIndex = monthNames.indexOf(monthDayYearMatch[1].toLowerCase());
    const day = parseInt(monthDayYearMatch[2]);
    const year = parseInt(monthDayYearMatch[3]);
    let hours = parseInt(monthDayYearMatch[4]);
    const minutes = parseInt(monthDayYearMatch[5]);
    const isPM = monthDayYearMatch[6].toLowerCase() === "pm";
    
    if (monthIndex !== -1) {
      if (isPM && hours !== 12) hours += 12;
      if (!isPM && hours === 12) hours = 0;
      
      const date = new Date(year, monthIndex, day, hours, minutes, 0, 0);
      console.log("✅ Extracted date from 'Month Day, Year at Time' pattern:", date.toISOString());
      return date;
    }
  }

  // Pattern 2: "December 13th, 2025 at 1 PM" (without minutes)
  const monthDayYearPatternNoMin = /(january|february|march|april|may|june|july|august|september|october|november|december)\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\s+at\s+(\d{1,2})\s*(am|pm)/i;
  const monthDayYearMatchNoMin = message.match(monthDayYearPatternNoMin);
  if (monthDayYearMatchNoMin) {
    const monthNames = ["january", "february", "march", "april", "may", "june", 
                        "july", "august", "september", "october", "november", "december"];
    const monthIndex = monthNames.indexOf(monthDayYearMatchNoMin[1].toLowerCase());
    const day = parseInt(monthDayYearMatchNoMin[2]);
    const year = parseInt(monthDayYearMatchNoMin[3]);
    let hours = parseInt(monthDayYearMatchNoMin[4]);
    const isPM = monthDayYearMatchNoMin[5].toLowerCase() === "pm";
    
    if (monthIndex !== -1) {
      if (isPM && hours !== 12) hours += 12;
      if (!isPM && hours === 12) hours = 0;
      
      const date = new Date(year, monthIndex, day, hours, 0, 0, 0);
      console.log("✅ Extracted date from 'Month Day, Year at Time' pattern (no minutes):", date.toISOString());
      return date;
    }
  }

  // Pattern 3: "make the date December 13th, 2025 at 1:51 PM"
  const makeDatePattern = /make\s+the\s+date\s+(january|february|march|april|may|june|july|august|september|october|november|december)\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\s+at\s+(\d{1,2}):(\d{2})\s*(am|pm)/i;
  const makeDateMatch = message.match(makeDatePattern);
  if (makeDateMatch) {
    const monthNames = ["january", "february", "march", "april", "may", "june", 
                        "july", "august", "september", "october", "november", "december"];
    const monthIndex = monthNames.indexOf(makeDateMatch[1].toLowerCase());
    const day = parseInt(makeDateMatch[2]);
    const year = parseInt(makeDateMatch[3]);
    let hours = parseInt(makeDateMatch[4]);
    const minutes = parseInt(makeDateMatch[5]);
    const isPM = makeDateMatch[6].toLowerCase() === "pm";
    
    if (monthIndex !== -1) {
      if (isPM && hours !== 12) hours += 12;
      if (!isPM && hours === 12) hours = 0;
      
      const date = new Date(year, monthIndex, day, hours, minutes, 0, 0);
      console.log("✅ Extracted date from 'make the date' pattern:", date.toISOString());
      return date;
    }
  }

  // Pattern 4: Standard date formats MM/DD/YYYY or YYYY-MM-DD with time
  const standardDatePattern = /(\d{1,2}\/\d{1,2}\/\d{4}|\d{4}-\d{2}-\d{2})\s+at\s+(\d{1,2}):(\d{2})\s*(am|pm)/i;
  const standardDateMatch = message.match(standardDatePattern);
  if (standardDateMatch) {
    const dateStr = standardDateMatch[1];
    let hours = parseInt(standardDateMatch[2]);
    const minutes = parseInt(standardDateMatch[3]);
    const isPM = standardDateMatch[4].toLowerCase() === "pm";
    
    const date = new Date(dateStr);
    if (!isNaN(date.getTime())) {
      if (isPM && hours !== 12) hours += 12;
      if (!isPM && hours === 12) hours = 0;
      date.setHours(hours, minutes, 0, 0);
      console.log("✅ Extracted date from standard format:", date.toISOString());
      return date;
    }
  }

  // Pattern 5: "tomorrow"
  if (lowerMessage.includes("tomorrow")) {
    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    // Try to extract time
    const timeMatch = message.match(/(\d{1,2}):(\d{2})\s*(am|pm)|\d{1,2}\s*(am|pm)/i);
    if (timeMatch) {
      let hours = parseInt(timeMatch[1] || timeMatch[0].match(/\d+/)?.[0] || "0");
      const minutes = timeMatch[2] ? parseInt(timeMatch[2]) : 0;
      const isPM = (timeMatch[3] || timeMatch[4] || "").toLowerCase() === "pm";
      if (isPM && hours !== 12) hours += 12;
      if (!isPM && hours === 12) hours = 0;
      tomorrow.setHours(hours, minutes, 0, 0);
    } else {
      tomorrow.setHours(currentAppt.getHours(), currentAppt.getMinutes(), 0, 0);
    }
    console.log("✅ Extracted 'tomorrow':", tomorrow.toISOString());
    return tomorrow;
  }

  // Pattern 6: "next week"
  if (lowerMessage.includes("next week")) {
    const nextWeek = new Date(currentAppt);
    nextWeek.setDate(nextWeek.getDate() + 7);
    const timeMatch = message.match(/(\d{1,2}):(\d{2})\s*(am|pm)|\d{1,2}\s*(am|pm)/i);
    if (timeMatch) {
      let hours = parseInt(timeMatch[1] || timeMatch[0].match(/\d+/)?.[0] || "0");
      const minutes = timeMatch[2] ? parseInt(timeMatch[2]) : 0;
      const isPM = (timeMatch[3] || timeMatch[4] || "").toLowerCase() === "pm";
      if (isPM && hours !== 12) hours += 12;
      if (!isPM && hours === 12) hours = 0;
      nextWeek.setHours(hours, minutes, 0, 0);
    } else {
      nextWeek.setHours(currentAppt.getHours(), currentAppt.getMinutes(), 0, 0);
    }
    console.log("✅ Extracted 'next week':", nextWeek.toISOString());
    return nextWeek;
  }

  // Pattern 7: Try standard date formats without time
  const datePatterns = [
    /(\d{1,2})\/(\d{1,2})\/(\d{4})/,
    /(\d{4})-(\d{2})-(\d{2})/,
  ];

  for (const pattern of datePatterns) {
    const match = message.match(pattern);
    if (match) {
      const date = new Date(match[0]);
      if (!isNaN(date.getTime())) {
        // Extract time from message
        const timeMatch = message.match(/(\d{1,2}):(\d{2})\s*(am|pm)|\d{1,2}\s*(am|pm)/i);
        if (timeMatch) {
          let hours = parseInt(timeMatch[1] || timeMatch[0].match(/\d+/)?.[0] || "0");
          const minutes = timeMatch[2] ? parseInt(timeMatch[2]) : 0;
          const isPM = (timeMatch[3] || timeMatch[4] || "").toLowerCase() === "pm";
          if (isPM && hours !== 12) hours += 12;
          if (!isPM && hours === 12) hours = 0;
          date.setHours(hours, minutes, 0, 0);
        } else {
          date.setHours(currentAppt.getHours(), currentAppt.getMinutes(), 0, 0);
        }
        console.log("✅ Extracted date from standard pattern:", date.toISOString());
        return date;
      }
    }
  }

  console.log("❌ Could not extract date from message");
  return null;
}

