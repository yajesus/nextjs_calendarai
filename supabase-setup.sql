-- Supabase Database Setup Script
-- Run this in your Supabase SQL Editor

-- Create appointments table
CREATE TABLE IF NOT EXISTS appointments (
  id SERIAL PRIMARY KEY,
  patient_name VARCHAR(255) NOT NULL,
  phone VARCHAR(20) NOT NULL,
  appointment_time TIMESTAMP NOT NULL,
  status VARCHAR(50) DEFAULT 'pending',
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Create index on appointment_time for better query performance
CREATE INDEX IF NOT EXISTS idx_appointment_time ON appointments(appointment_time);

-- Create function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Create trigger to automatically update updated_at
CREATE TRIGGER update_appointments_updated_at 
    BEFORE UPDATE ON appointments 
    FOR EACH ROW 
    EXECUTE FUNCTION update_updated_at_column();

-- Insert sample appointment data
INSERT INTO appointments (patient_name, phone, appointment_time, status) VALUES
  ('John Doe', '+1234567890', NOW() + INTERVAL '1 day', 'pending'),
  ('Jane Smith', '+1234567891', NOW() + INTERVAL '2 days', 'pending'),
  ('Bob Johnson', '+1234567892', NOW() + INTERVAL '3 days', 'confirmed'),
  ('Alice Williams', '+1234567893', NOW() + INTERVAL '4 days', 'pending'),
  ('Charlie Brown', '+1234567894', NOW() + INTERVAL '5 days', 'pending')
ON CONFLICT DO NOTHING;

-- Enable Row Level Security (RLS) - Optional but recommended
ALTER TABLE appointments ENABLE ROW LEVEL SECURITY;

-- Create a policy that allows all operations (adjust based on your security needs)
CREATE POLICY "Allow all operations on appointments" ON appointments
  FOR ALL
  USING (true)
  WITH CHECK (true);

