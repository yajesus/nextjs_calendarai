"use client";
import { useState, useEffect, useRef } from "react";
import { Phone, PhoneOff, Send, Loader2, Bot } from "lucide-react";
import { format } from "date-fns";

type Appointment = {
  id: number;
  patient_name: string;
  phone: string;
  appointment_time: string;
  status: string;
};

type Message = {
  role: "assistant" | "user";
  content: string;
  timestamp: Date;
};

type MockCallInterfaceProps = {
  appointment: Appointment;
  onEndCall: () => void;
  onAppointmentUpdated?: () => void; // Callback to refresh appointments after update
};

export default function MockCallInterface({
  appointment,
  onEndCall,
  onAppointmentUpdated,
}: MockCallInterfaceProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputMessage, setInputMessage] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [callStatus, setCallStatus] = useState<"ringing" | "connected" | "ended">("ringing");
  const [openAIStatus, setOpenAIStatus] = useState<{
    configured: boolean;
    message: string;
  } | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Check OpenAI status
    async function checkOpenAIStatus() {
      try {
        const res = await fetch("/api/check-openai");
        if (res.ok) {
          const data = await res.json();
          setOpenAIStatus(data);
        }
      } catch (err) {
        console.error("Failed to check OpenAI status:", err);
      }
    }
    checkOpenAIStatus();

    // Simulate call connection
    const timer = setTimeout(() => {
      setCallStatus("connected");
      // Initialize with AI greeting
      const greeting = `Hello ${appointment.patient_name}, this is a reminder call about your appointment scheduled for ${format(new Date(appointment.appointment_time), "PPP 'at' p")}. Can you please confirm if you'll be able to make it, or would you like to reschedule?`;
      setMessages([
        {
          role: "assistant",
          content: greeting,
          timestamp: new Date(),
        },
      ]);
    }, 2000);

    return () => clearTimeout(timer);
  }, [appointment]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSendMessage = async () => {
    if (!inputMessage.trim() || isLoading) return;

    const userMessage: Message = {
      role: "user",
      content: inputMessage,
      timestamp: new Date(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setInputMessage("");
    setIsLoading(true);

    try {
      // Call AI API to get response
      const response = await fetch("/api/ai-conversation", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messages: [...messages, userMessage].map((m) => ({
            role: m.role,
            content: m.content,
          })),
          appointment: {
            id: appointment.id,
            patient_name: appointment.patient_name,
            appointment_time: appointment.appointment_time,
            status: appointment.status,
          },
        }),
      });

      if (!response.ok) {
        throw new Error("Failed to get AI response");
      }

      const data = await response.json();
      const aiMessage: Message = {
        role: "assistant",
        content: data.message,
        timestamp: new Date(),
      };

      setMessages((prev) => [...prev, aiMessage]);

      // Check if AI wants to update appointment
      if (data.shouldUpdate) {
        await updateAppointment(data.updateData);
      }
    } catch (error) {
      console.error("Error sending message:", error);
      const errorMessage: Message = {
        role: "assistant",
        content: "I'm sorry, I'm having trouble processing your request. Could you please try again?",
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
    }
  };

  const updateAppointment = async (updateData: {
    status?: string;
    appointment_time?: string;
  }) => {
    try {
      console.log("🔄 Updating appointment:", appointment.id, updateData);
      
      const response = await fetch(`/api/appointments/${appointment.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(updateData),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: "Unknown error" }));
        console.error("❌ Failed to update appointment:", errorData);
        throw new Error(errorData.error || `Failed to update appointment: ${response.statusText}`);
      }

      const updatedAppointment = await response.json();
      console.log("✅ Appointment updated successfully:", updatedAppointment);
      
      // Update local appointment state if time was changed
      if (updateData.appointment_time) {
        // Update the appointment object to reflect new time
        const updatedAppt = { ...appointment, ...updateData };
        console.log("📅 Updated appointment time:", updatedAppt);
      }
      
      // Show success message to user
      const successMessage: Message = {
        role: "assistant",
        content: `Great! I've updated your appointment${updateData.status ? ` status to ${updateData.status}` : ""}${updateData.appointment_time ? ` and rescheduled it to ${format(new Date(updateData.appointment_time), "PPP 'at' p")}` : ""}.`,
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, successMessage]);
      
      // Refresh appointments in parent component
      if (onAppointmentUpdated) {
        console.log("🔄 Triggering appointment refresh...");
        onAppointmentUpdated();
      }
    } catch (error: any) {
      console.error("❌ Error updating appointment:", error);
      const errorMessage: Message = {
        role: "assistant",
        content: `I'm sorry, I encountered an error while updating your appointment: ${error.message || "Unknown error"}. Please try again or contact support.`,
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, errorMessage]);
    }
  };

  const handleEndCall = () => {
    setCallStatus("ended");
    setTimeout(() => {
      onEndCall();
    }, 500);
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-2 sm:p-4">
      <div className="bg-white rounded-lg shadow-2xl w-full max-w-md h-[90vh] sm:h-[600px] max-h-[90vh] flex flex-col border border-slate-200">
        {/* Call Header */}
        <div className="bg-gradient-to-r from-slate-700 to-slate-800 text-white p-4 sm:p-6 rounded-t-lg flex-shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              <h2 className="text-lg sm:text-xl font-semibold truncate">{appointment.patient_name}</h2>
              <p className="text-xs sm:text-sm text-slate-200 truncate">{appointment.phone}</p>
              <p className="text-xs text-slate-300 mt-1 truncate">
                {format(new Date(appointment.appointment_time), "PPP 'at' p")}
              </p>
            </div>
            <button
              onClick={handleEndCall}
              className="p-2 sm:p-3 rounded-full bg-red-600 hover:bg-red-700 transition-colors active:scale-95 flex-shrink-0 shadow-sm"
              aria-label="End call"
            >
              <PhoneOff size={20} className="sm:w-6 sm:h-6" />
            </button>
          </div>
          <div className="mt-3 sm:mt-4 text-center space-y-2">
            {callStatus === "ringing" && (
              <div className="flex items-center justify-center gap-2">
                <div className="relative w-5 h-5 sm:w-6 sm:h-6">
                  <Phone className="animate-pulse text-white w-full h-full" />
                  <div className="absolute inset-0 border-2 border-white rounded-full animate-ping opacity-75"></div>
                </div>
                <span className="text-xs sm:text-sm text-slate-200">Connecting...</span>
              </div>
            )}
            {callStatus === "connected" && (
              <div className="flex items-center justify-center gap-2">
                <div className="w-2 h-2 bg-emerald-400 rounded-full animate-pulse"></div>
                <span className="text-xs sm:text-sm text-slate-200">Call Connected</span>
              </div>
            )}
            {openAIStatus && callStatus === "connected" && (
              <div
                className={`flex items-center justify-center gap-1 text-xs px-2 py-1 rounded-md border ${
                  openAIStatus.configured
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : "bg-amber-50 text-amber-700 border-amber-200"
                }`}
                title={openAIStatus.message}
              >
                <Bot size={10} className="sm:w-3 sm:h-3" />
                <span className="text-xs">
                  {openAIStatus.configured ? "AI Enhanced" : "Rule-based"}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Messages Area */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 bg-slate-50 min-h-0">
          {callStatus === "ringing" ? (
            <div className="flex items-center justify-center h-full">
              <div className="text-center">
                <div className="relative w-16 h-16 sm:w-20 sm:h-20 mx-auto mb-4">
                  <Phone className="absolute inset-0 animate-pulse text-slate-600 w-full h-full" />
                  <div className="absolute inset-0 border-4 border-slate-300 rounded-full animate-ping opacity-50"></div>
                </div>
                <p className="text-sm sm:text-base text-slate-600">Connecting to {appointment.patient_name}...</p>
              </div>
            </div>
          ) : (
            <div className="space-y-3 sm:space-y-4">
              {messages.map((message, index) => (
                <div
                  key={index}
                  className={`flex ${
                    message.role === "user" ? "justify-end" : "justify-start"
                  }`}
                >
                  <div
                    className={`max-w-[85%] sm:max-w-[80%] rounded-lg p-2.5 sm:p-3 ${
                      message.role === "user"
                        ? "bg-slate-700 text-white"
                        : "bg-white text-slate-800 shadow-sm border border-slate-200"
                    }`}
                  >
                    <p className="text-xs sm:text-sm break-words whitespace-pre-wrap">{message.content}</p>
                    <p className={`text-xs opacity-70 mt-1 ${
                      message.role === "user" ? "text-slate-300" : "text-slate-500"
                    }`}>
                      {format(message.timestamp, "HH:mm")}
                    </p>
                  </div>
                </div>
              ))}
              {isLoading && (
                <div className="flex justify-start">
                  <div className="bg-white rounded-lg p-2.5 sm:p-3 shadow-sm border border-slate-200">
                    <Loader2 className="animate-spin text-slate-600 sm:w-5 sm:h-5" size={18} />
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {/* Input Area */}
        {callStatus === "connected" && (
          <div className="p-3 sm:p-4 border-t border-slate-200 bg-white rounded-b-lg flex-shrink-0">
            <div className="flex gap-2">
              <input
                type="text"
                value={inputMessage}
                onChange={(e) => setInputMessage(e.target.value)}
                onKeyPress={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleSendMessage();
                  }
                }}
                placeholder="Type your message..."
                className="flex-1 px-3 sm:px-4 py-2 text-sm sm:text-base border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-500 focus:border-slate-500"
                disabled={isLoading}
              />
              <button
                onClick={handleSendMessage}
                disabled={isLoading || !inputMessage.trim()}
                className="px-3 sm:px-4 py-2 bg-slate-700 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors active:scale-95 flex-shrink-0 shadow-sm"
                aria-label="Send message"
              >
                <Send size={18} className="sm:w-5 sm:h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-500 mt-2 text-center hidden sm:block">
              Press Enter to send, or click the send button
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

