-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "full_name" VARCHAR(120) NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role" VARCHAR(10) NOT NULL DEFAULT 'CUSTOMER',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "services" (
    "id" UUID NOT NULL,
    "code" VARCHAR(60) NOT NULL,
    "type" VARCHAR(10) NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "area" VARCHAR(100) NOT NULL,
    "address" VARCHAR(255),
    "address_note" TEXT,
    "contact_phone" VARCHAR(30),
    "contact_email" VARCHAR(254),
    "latitude" DECIMAL(9,6),
    "longitude" DECIMAL(9,6),
    "coordinates_verified" BOOLEAN NOT NULL DEFAULT false,
    "description" TEXT,
    "amenities" JSONB,
    "destinations" JSONB,
    "duration_days" INTEGER,
    "itinerary" JSONB,
    "conditions" TEXT,
    "image_url" TEXT,
    "image_attribution" JSONB,
    "source_urls" JSONB,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "services_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "service_options" (
    "id" UUID NOT NULL,
    "code" VARCHAR(80) NOT NULL,
    "service_id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "unit_price_vnd" BIGINT,
    "price_status" VARCHAR(20) NOT NULL DEFAULT 'REFERENCE',
    "price_note" TEXT,
    "source_url" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "service_options_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "availability" (
    "option_id" UUID NOT NULL,
    "service_date" DATE NOT NULL,
    "capacity" INTEGER NOT NULL,
    "reserved_count" INTEGER NOT NULL DEFAULT 0,
    "is_simulated" BOOLEAN NOT NULL DEFAULT true,
    "note" VARCHAR(160),

    CONSTRAINT "availability_pkey" PRIMARY KEY ("option_id","service_date")
);

-- CreateTable
CREATE TABLE "bookings" (
    "id" UUID NOT NULL,
    "option_id" UUID NOT NULL,
    "user_id" UUID,
    "source" VARCHAR(10) NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE,
    "quantity" INTEGER NOT NULL,
    "contact_name" VARCHAR(120) NOT NULL,
    "contact_phone" VARCHAR(20) NOT NULL,
    "contact_email" VARCHAR(254),
    "unit_price_vnd" BIGINT NOT NULL,
    "total_amount_vnd" BIGINT NOT NULL,
    "status" VARCHAR(16) NOT NULL DEFAULT 'CONFIRMED',
    "request_key" UUID NOT NULL,
    "request_owner" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "bookings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "services_code_key" ON "services"("code");

-- CreateIndex
CREATE INDEX "services_type_area_is_active_idx" ON "services"("type", "area", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "service_options_code_key" ON "service_options"("code");

-- CreateIndex
CREATE UNIQUE INDEX "service_options_service_id_name_key" ON "service_options"("service_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "bookings_request_key_key" ON "bookings"("request_key");

-- CreateIndex
CREATE INDEX "bookings_user_id_created_at_idx" ON "bookings"("user_id", "created_at");

-- AddForeignKey
ALTER TABLE "service_options" ADD CONSTRAINT "service_options_service_id_fkey" FOREIGN KEY ("service_id") REFERENCES "services"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "availability" ADD CONSTRAINT "availability_option_id_fkey" FOREIGN KEY ("option_id") REFERENCES "service_options"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_option_id_fkey" FOREIGN KEY ("option_id") REFERENCES "service_options"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
