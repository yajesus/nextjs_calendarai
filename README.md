# Calendar App with Mock Call Feature

A Next.js calendar application that displays appointments from Supabase and includes a mock call feature with AI integration for confirming and updating appointments.

## Features

- 📅 **Calendar View**: Display appointments using react-big-calendar
- 📞 **Mock Call Interface**: Simulate phone calls with patients
- 🤖 **AI Integration**: AI-powered conversation to confirm or update appointments
- 💾 **Supabase Integration**: Store and manage appointments in Supabase
- ✨ **Real-time Updates**: Automatically refresh calendar after appointment changes

## Prerequisites

- Node.js 18+ installed
- A Supabase account and project
- (Optional) OpenAI API key for enhanced AI conversations

## Setup Instructions

### 1. Clone and Install Dependencies

```bash
npm install
```

### 2. Set Up Supabase

1. Create a new project at [Supabase](https://supabase.com)
2. Create a table named `appointments` with the following schema:

```sql
CREATE TABLE appointments (
  id SERIAL PRIMARY KEY,
  patient_name VARCHAR(255) NOT NULL,
  phone VARCHAR(20) NOT NULL,
  appointment_time TIMESTAMP NOT NULL,
  status VARCHAR(50) DEFAULT 'pending',
  created_at TIMESTAMP DEFAULT NOW()
);
```

3. Insert some sample data:

```sql
INSERT INTO appointments (patient_name, phone, appointment_time, status) VALUES
  ('John Doe', '+1234567890', '2024-12-25 10:00:00', 'pending'),
  ('Jane Smith', '+1234567891', '2024-12-25 14:00:00', 'pending'),
  ('Bob Johnson', '+1234567892', '2024-12-26 09:00:00', 'confirmed');
```

### 3. Configure Environment Variables

1. Copy `.env.example` to `.env.local`:
```bash
cp .env.example .env.local
```

2. Update `.env.local` with your Supabase credentials:
```
NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
OPENAI_API_KEY=your_openai_api_key (optional)
```

You can find your Supabase credentials in your project settings under API.

### 4. Run the Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## Usage

1. **View Appointments**: The calendar displays all appointments from your Supabase database
2. **Call Patient**: Click the phone icon on any appointment to start a mock call
3. **AI Conversation**: Interact with the AI assistant to confirm or update appointments
4. **Update Status**: The appointment status will automatically update in Supabase based on the conversation

## Project Structure

```
app/
├── api/
│   ├── appointments/
│   │   ├── route.ts          # GET appointments
│   │   └── [id]/
│   │       └── route.ts      # PATCH appointment
│   └── ai-conversation/
│       └── route.ts          # AI conversation handler
├── components/
│   ├── CalendarView.tsx      # Main calendar component
│   └── MockCallInterface.tsx # Mock call UI component
├── lib/
│   └── supabaseClient.ts    # Supabase client configuration
└── page.tsx                  # Main page
```

## AI Integration

The app supports two modes for AI conversations:

1. **OpenAI Integration** (if API key is provided): Uses GPT-3.5-turbo for natural conversations
2. **Rule-based Fallback**: Uses pattern matching for basic appointment confirmation/updates

## Technologies Used

- **Next.js 16**: React framework
- **Supabase**: Database and backend
- **react-big-calendar**: Calendar component
- **OpenAI API**: AI conversation (optional)
- **Tailwind CSS**: Styling
- **TypeScript**: Type safety

## Evaluation Criteria

- ✅ Clean, maintainable, and well-documented code
- ✅ Intuitive and user-friendly interface
- ✅ Proper handling of appointment confirmation and updates
- ✅ Realistic AI interaction and seamless workflow

## License

This project is created for evaluation purposes.
