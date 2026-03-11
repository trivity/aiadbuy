-- Users table
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  company_name VARCHAR(255),
  is_admin BOOLEAN DEFAULT false,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  subscription_tier VARCHAR(50) DEFAULT 'starter' -- 'starter', 'pro', 'enterprise'
);

-- API Keys table
CREATE TABLE IF NOT EXISTS api_keys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  meta_api_key VARCHAR(500),
  openai_api_key VARCHAR(500),
  claude_api_key VARCHAR(500),
  meta_ad_account_id VARCHAR(255),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Campaign Settings table
CREATE TABLE IF NOT EXISTS campaign_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  campaign_name VARCHAR(255) NOT NULL,
  daily_spend_cap DECIMAL(10, 2) DEFAULT 50.00,
  min_performance_threshold DECIMAL(5, 2) DEFAULT 1.0,
  pause_if_cpc_exceeds DECIMAL(10, 2) DEFAULT 5.00,
  approval_required BOOLEAN DEFAULT true,
  auto_deploy BOOLEAN DEFAULT false,
  target_audience JSONB,
  competitor_keywords TEXT[],
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Generated Ads table
CREATE TABLE IF NOT EXISTS generated_ads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  campaign_id UUID REFERENCES campaign_settings(id) ON DELETE SET NULL,
  ad_copy TEXT,
  headline VARCHAR(255),
  image_url VARCHAR(500),
  video_url VARCHAR(500),
  cta_button VARCHAR(100),
  target_audience JSONB,
  estimated_daily_budget DECIMAL(10, 2),
  meta_ad_id VARCHAR(255),
  status VARCHAR(50) DEFAULT 'pending_approval', -- 'pending_approval', 'approved', 'deployed', 'rejected', 'paused'
  approval_sent_at TIMESTAMP,
  approved_at TIMESTAMP,
  deployed_at TIMESTAMP,
  performance_data JSONB,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Ad Library Competitors table
CREATE TABLE IF NOT EXISTS ad_library_competitors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  competitor_ad_id VARCHAR(255),
  competitor_name VARCHAR(255),
  ad_copy TEXT,
  image_url VARCHAR(500),
  impressions INT,
  engagement INT,
  estimated_reach INT,
  fetched_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Approval Workflow table
CREATE TABLE IF NOT EXISTS approval_workflows (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  ad_id UUID REFERENCES generated_ads(id) ON DELETE CASCADE,
  approver_email VARCHAR(255) NOT NULL,
  status VARCHAR(50) DEFAULT 'pending', -- 'pending', 'approved', 'rejected', 'expired'
  approval_token VARCHAR(255) UNIQUE NOT NULL,
  sent_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  responded_at TIMESTAMP,
  response_reason TEXT,
  expires_at TIMESTAMP
);

-- Stripe Customers table
CREATE TABLE IF NOT EXISTS stripe_customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  stripe_customer_id VARCHAR(255) UNIQUE,
  subscription_id VARCHAR(255),
  current_tier VARCHAR(50) DEFAULT 'starter',
  billing_email VARCHAR(255),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Subscription Packages table (admin-managed)
CREATE TABLE IF NOT EXISTS subscription_packages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(100) NOT NULL,
  slug VARCHAR(100) UNIQUE NOT NULL,
  price_monthly DECIMAL(10, 2) NOT NULL,
  price_yearly DECIMAL(10, 2),
  stripe_price_id_monthly VARCHAR(255),
  stripe_price_id_yearly VARCHAR(255),
  max_campaigns INT DEFAULT 1,
  max_ads_per_month INT DEFAULT 50,
  features JSONB,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Performance Monitoring Logs
CREATE TABLE IF NOT EXISTS performance_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ad_id UUID REFERENCES generated_ads(id) ON DELETE CASCADE,
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  cpc DECIMAL(10, 4),
  ctr DECIMAL(8, 6),
  impressions INT,
  clicks INT,
  conversions INT,
  spend DECIMAL(10, 2),
  logged_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_api_keys_user_id ON api_keys(user_id);
CREATE INDEX IF NOT EXISTS idx_campaign_settings_user_id ON campaign_settings(user_id);
CREATE INDEX IF NOT EXISTS idx_generated_ads_user_id ON generated_ads(user_id);
CREATE INDEX IF NOT EXISTS idx_generated_ads_status ON generated_ads(status);
CREATE INDEX IF NOT EXISTS idx_approval_workflows_token ON approval_workflows(approval_token);
CREATE INDEX IF NOT EXISTS idx_approval_workflows_ad_id ON approval_workflows(ad_id);
CREATE INDEX IF NOT EXISTS idx_performance_logs_ad_id ON performance_logs(ad_id);

-- Seed default packages
INSERT INTO subscription_packages (name, slug, price_monthly, price_yearly, max_campaigns, max_ads_per_month, features) VALUES
  ('Starter', 'starter', 29.00, 290.00, 1, 50, '{"email_approvals": true, "performance_dashboard": true, "support": "basic"}'),
  ('Pro', 'pro', 99.00, 990.00, 5, -1, '{"email_approvals": true, "performance_dashboard": true, "advanced_workflows": true, "real_time_alerts": true, "support": "priority"}'),
  ('Enterprise', 'enterprise', 0.00, 0.00, -1, -1, '{"email_approvals": true, "performance_dashboard": true, "advanced_workflows": true, "real_time_alerts": true, "dedicated_manager": true, "custom_integrations": true, "white_label": true, "support": "dedicated"}')
ON CONFLICT (slug) DO NOTHING;
