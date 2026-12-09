-- Automatic daily tiffin records. Existing customers, bookings, and payments are untouched.

CREATE TABLE `daily_meal_records` (
    `id` VARCHAR(191) NOT NULL,
    `customer_id` VARCHAR(191) NOT NULL,
    `meal_date` VARCHAR(191) NOT NULL,
    `meal_type` VARCHAR(191) NOT NULL,
    `food_type` VARCHAR(191) NOT NULL,
    `status` VARCHAR(191) NOT NULL DEFAULT 'Scheduled',
    `counted_at` DATETIME(3) NULL,
    `note` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `daily_meal_records_customer_date_meal`(`customer_id`, `meal_date`, `meal_type`),
    INDEX `daily_meal_records_meal_date_meal_type_status_idx`(`meal_date`, `meal_type`, `status`),
    INDEX `daily_meal_records_customer_id_meal_date_idx`(`customer_id`, `meal_date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `daily_meal_records` ADD CONSTRAINT `daily_meal_records_customer_id_fkey` FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
