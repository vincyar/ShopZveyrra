-- ShopZveyrra — Products Table
-- Run this for a fresh setup.
-- For existing tables, see the migration comment at the bottom.

CREATE TABLE public.products (
    id           UUID DEFAULT extensions.uuid_generate_v4() PRIMARY KEY,
    created_at   TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    title        TEXT NOT NULL,
    description  TEXT,
    image_url    TEXT NOT NULL,
    -- FIX: price is now nullable. The original schema had NOT NULL with no
    --      default, but the admin form never sent a price → every insert failed.
    --      Price is optional for an affiliate site anyway.
    price        NUMERIC(10, 2) DEFAULT NULL,
    category     TEXT NOT NULL,
    section      TEXT DEFAULT 'Featured' NOT NULL,
    affiliate_link TEXT NOT NULL
);

-- Row Level Security
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public can view products"
ON public.products FOR SELECT USING (true);

CREATE POLICY "Authenticated users can insert"
ON public.products FOR INSERT WITH CHECK (auth.role() = 'authenticated');

CREATE POLICY "Authenticated users can update"
ON public.products FOR UPDATE USING (auth.role() = 'authenticated');

CREATE POLICY "Authenticated users can delete"
ON public.products FOR DELETE USING (auth.role() = 'authenticated');

-- ── Migration (existing table) ─────────────────────────────────────────
-- If your table already exists, run just these two lines in the SQL editor:
--
-- ALTER TABLE public.products ALTER COLUMN price DROP NOT NULL;
-- ALTER TABLE public.products ALTER COLUMN price SET DEFAULT NULL;

-- ── Storage Bucket Setup ─────────────────────────────────────────────
-- Run these commands to create the product-images bucket if it doesn't exist
INSERT INTO storage.buckets (id, name, public) 
VALUES ('product-images', 'product-images', true)
ON CONFLICT (id) DO NOTHING;

-- Storage RLS Policies
CREATE POLICY "Public Access" 
ON storage.objects FOR SELECT 
USING ( bucket_id = 'product-images' );

CREATE POLICY "Authenticated Insert" 
ON storage.objects FOR INSERT 
WITH CHECK ( bucket_id = 'product-images' AND auth.role() = 'authenticated' );

CREATE POLICY "Authenticated Update" 
ON storage.objects FOR UPDATE 
WITH CHECK ( bucket_id = 'product-images' AND auth.role() = 'authenticated' );

CREATE POLICY "Authenticated Delete" 
ON storage.objects FOR DELETE 
USING ( bucket_id = 'product-images' AND auth.role() = 'authenticated' );

-- ── Categories Table ─────────────────────────────────────────────────
CREATE TABLE public.categories (
    id UUID DEFAULT extensions.uuid_generate_v4() PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Categories RLS
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public can view categories"
ON public.categories FOR SELECT USING (true);

CREATE POLICY "Authenticated users can insert categories"
ON public.categories FOR INSERT WITH CHECK (auth.role() = 'authenticated');

CREATE POLICY "Authenticated users can update categories"
ON public.categories FOR UPDATE USING (auth.role() = 'authenticated');

CREATE POLICY "Authenticated users can delete categories"
ON public.categories FOR DELETE USING (auth.role() = 'authenticated');

-- ── Migration: Copy existing categories into the new table ────────────
-- Run this block in the Supabase SQL Editor if you already have products
-- INSERT INTO public.categories (name)
-- SELECT DISTINCT category FROM public.products WHERE category IS NOT NULL
-- ON CONFLICT (name) DO NOTHING;
