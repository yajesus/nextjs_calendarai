"use client";
import { Calendar, dateFnsLocalizer } from "react-big-calendar";
import { format, parse, startOfWeek, getDay } from "date-fns";
import { enUS } from "date-fns/locale/en-US";
import "react-big-calendar/lib/css/react-big-calendar.css";
import { useEffect, useState } from "react";
import { Phone, Bot, AlertCircle } from "lucide-react";
import MockCallInterface from "./MockCallInterface";

const locales = { "en-US": enUS };
const localizer = dateFnsLocalizer({
  format,
  parse,
  startOfWeek,
  getDay,
  locales,
});

type Appointment = {
  id: number;
  patient_name: string;
  phone: string;
  appointment_time: string;
  status: string;
};

export default function CalendarView() {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [selectedAppointment, setSelectedAppointment] =
    useState<Appointment | null>(null);
  const [showCallInterface, setShowCallInterface] = useState(false);
  const [loading, setLoading] = useState(true);
  const [openAIStatus, setOpenAIStatus] = useState<{
    configured: boolean;
    message: string;
  } | null>(null);

  useEffect(() => {
    fetchAppointments();
    checkOpenAIStatus();
  }, []);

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

  async function fetchAppointments() {
    try {
      setLoading(true);
      const res = await fetch("/api/appointments");
      if (!res.ok) throw new Error("API error: " + res.statusText);

      const data = await res.json();
      console.log("📦 API data:", data);
      setAppointments(data);
    } catch (err: any) {
      console.error("❌ Failed to fetch from API:", err.message);
    } finally {
      setLoading(false);
    }
  }

  const handleEventClick = (event: any) => {
    const appointment = appointments.find((appt) => appt.id === event.id);
    if (appointment) {
      setSelectedAppointment(appointment);
      setShowCallInterface(true);
    }
  };

  const handleCallButtonClick = (appointment: Appointment) => {
    setSelectedAppointment(appointment);
    setShowCallInterface(true);
  };

  const handleCallEnd = () => {
    setShowCallInterface(false);
    setSelectedAppointment(null);
    fetchAppointments(); // Refresh appointments after call
  };

  const events = appointments.map((appt) => ({
    id: appt.id,
    title: `${appt.patient_name} (${appt.status})`,
    start: new Date(appt.appointment_time),
    end: new Date(new Date(appt.appointment_time).getTime() + 30 * 60 * 1000),
    resource: appt,
  }));

  const EventComponent = ({ event }: any) => {
    const appointment = event.resource;
    return (
      <div className="flex items-center justify-between w-full h-full p-1">
        <span className="text-xs font-bold truncate text-slate-800 text-white">{event.title}</span>
        <button
          onClick={(e) => {
            e.stopPropagation();
            handleCallButtonClick(appointment);
          }}
          className="ml-1 p-1 rounded bg-slate-700 hover:bg-slate-800 text-white flex-shrink-0 transition-colors"
          title="Call patient"
        >
          <Phone size={12} />
        </button>
      </div>
    );
  };

  return (
    <div className="p-3 sm:p-4 md:p-6 min-h-screen bg-slate-50">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between mb-4 gap-2">
        <h1 className="text-xl sm:text-2xl font-semibold text-slate-800">Appointment Calendar</h1>
        {openAIStatus && (
          <div
            className={`flex items-center gap-2 px-2 sm:px-3 py-1.5 sm:py-2 rounded-md text-xs sm:text-sm border ${
              openAIStatus.configured
                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                : "bg-amber-50 text-amber-700 border-amber-200"
            }`}
            title={openAIStatus.message}
          >
            {openAIStatus.configured ? (
              <Bot size={14} className="sm:w-4 sm:h-4" />
            ) : (
              <AlertCircle size={14} className="sm:w-4 sm:h-4" />
            )}
            <span className="hidden sm:inline">
              {openAIStatus.configured
                ? "AI Enhanced"
                : "Rule-based Mode"}
            </span>
          </div>
        )}
      </div>

      {loading ? (
        <div className="bg-white p-8 rounded-lg shadow-sm border border-slate-200 flex flex-col items-center justify-center min-h-[400px]">
          <div className="relative w-16 h-16 mb-4">
            <div className="absolute inset-0 border-4 border-slate-200 rounded-full"></div>
            <div className="absolute inset-0 border-4 border-slate-600 rounded-full border-t-transparent animate-spin"></div>
          </div>
          <p className="text-slate-600 font-medium">Loading appointments...</p>
        </div>
      ) : (
        <>
          <div className="bg-white p-2 sm:p-4 rounded-lg shadow-sm border border-slate-200 overflow-hidden">
            <div className="h-[600px] sm:h-[400px] md:h-[500px] lg:h-[600px]">
              <Calendar
                localizer={localizer}
                events={events}
                startAccessor="start"
                endAccessor="end"
                style={{ height: "100%" }}
                onSelectEvent={handleEventClick}
                components={{
                  event: EventComponent,
                }}
                views={["month", "week", "day", "agenda"]}
                defaultView="month"
              />
            </div>
          </div>

          {/* Appointments List with Call Buttons */}
          <div className="mt-4 sm:mt-6 bg-white p-3 sm:p-4 rounded-lg shadow-sm border border-slate-200">
            <h2 className="text-lg sm:text-xl font-semibold mb-3 sm:mb-4 text-slate-800">
              Upcoming Appointments
            </h2>
            <div className="space-y-2">
              {appointments.length === 0 ? (
                <p className="text-slate-500 text-center py-4">No appointments scheduled.</p>
              ) : (
                appointments.map((appt) => (
                  <div
                    key={appt.id}
                    className="flex flex-col sm:flex-row sm:items-center sm:justify-between p-3 border border-slate-200 rounded-lg hover:bg-slate-50 hover:border-slate-300 transition-colors gap-3 sm:gap-0"
                  >
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-sm sm:text-base truncate text-slate-900">{appt.patient_name}</p>
                      <p className="text-xs sm:text-sm text-slate-600">{appt.phone}</p>
                      <p className="text-xs sm:text-sm text-slate-500 mt-1">
                        {format(new Date(appt.appointment_time), "PPP 'at' p")}
                      </p>
                      <span
                        className={`inline-block mt-1 px-2 py-1 text-xs rounded-md font-medium ${
                          appt.status === "confirmed"
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            : appt.status === "pending"
                            ? "bg-amber-50 text-amber-700 border border-amber-200"
                            : "bg-slate-100 text-slate-700 border border-slate-200"
                        }`}
                      >
                        {appt.status}
                      </span>
                    </div>
                    <button
                      onClick={() => handleCallButtonClick(appt)}
                      className="self-start sm:self-auto p-2.5 sm:p-3 rounded-full bg-slate-700 hover:bg-slate-800 text-white shadow-sm transition-all active:scale-95"
                      title="Call patient"
                    >
                      <Phone size={18} className="sm:w-5 sm:h-5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </>
      )}

      {showCallInterface && selectedAppointment && (
        <MockCallInterface
          appointment={selectedAppointment}
          onEndCall={handleCallEnd}
          onAppointmentUpdated={fetchAppointments}
        />
      )}
    </div>
  );
}
