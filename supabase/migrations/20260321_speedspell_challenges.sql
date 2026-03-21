CREATE TABLE IF NOT EXISTS challenges (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  seed TEXT NOT NULL,
  starting_letter CHAR(1) NOT NULL,
  challenger_score INTEGER,
  challenger_chain JSONB,
  challenger_device_id TEXT,
  challenged_score INTEGER,
  challenged_chain JSONB,
  challenged_device_id TEXT,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'completed')),
  winner TEXT CHECK (winner IN ('challenger', 'challenged', 'tie')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);
ALTER TABLE challenges ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read challenges" ON challenges FOR SELECT USING (true);
CREATE POLICY "Anyone can insert challenges" ON challenges FOR INSERT WITH CHECK (true);
CREATE POLICY "Anyone can update challenges" ON challenges FOR UPDATE USING (true);
