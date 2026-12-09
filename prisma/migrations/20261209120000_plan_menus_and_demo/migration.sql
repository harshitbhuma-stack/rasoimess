-- Plan menus, per-plan veg/non-veg, lunch/dinner, and demo bookings.
-- Existing rows keep their prices, names, and customer history.

ALTER TABLE `subscription_plans` ADD COLUMN `dietMode` VARCHAR(191) NOT NULL DEFAULT 'VEG';
ALTER TABLE `subscription_plans` ADD COLUMN `packaging` VARCHAR(191) NOT NULL DEFAULT 'NORMAL';
ALTER TABLE `subscription_plans` ADD COLUMN `lunchEnabled` BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE `subscription_plans` ADD COLUMN `dinnerEnabled` BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE `subscription_plans` ADD COLUMN `lunchVeg` BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE `subscription_plans` ADD COLUMN `lunchNonVeg` BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE `subscription_plans` ADD COLUMN `dinnerVeg` BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE `subscription_plans` ADD COLUMN `dinnerNonVeg` BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE `subscription_plans` ADD COLUMN `menuConfig` LONGTEXT NULL;

UPDATE `subscription_plans`
SET `dietMode` = `foodPreference`
WHERE `foodPreference` IN ('VEG', 'NONVEG');

UPDATE `subscription_plans`
SET
  `lunchEnabled` = (`mealTiming` = 'BOTH' OR `mealTiming` = 'MORNING'),
  `dinnerEnabled` = (`mealTiming` = 'BOTH' OR `mealTiming` = 'EVENING');

UPDATE `subscription_plans`
SET
  `lunchVeg` = (`dietMode` <> 'NONVEG'),
  `dinnerVeg` = (`dietMode` <> 'NONVEG'),
  `lunchNonVeg` = (`dietMode` <> 'VEG'),
  `dinnerNonVeg` = (`dietMode` <> 'VEG');

ALTER TABLE `daily_bookings` ADD COLUMN `deliverySlot` VARCHAR(191) NULL;

CREATE TABLE `plan_nonveg_dishes` (
    `id` VARCHAR(191) NOT NULL,
    `planId` VARCHAR(191) NOT NULL,
    `meal` VARCHAR(191) NOT NULL,
    `dayOfWeek` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `quantity` VARCHAR(191) NOT NULL DEFAULT '1',
    `servesAs` VARCHAR(191) NOT NULL DEFAULT 'REPLACE_SABJI',
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `plan_nonveg_dishes_planId_meal_idx`(`planId`, `meal`),
    INDEX `plan_nonveg_dishes_planId_dayOfWeek_idx`(`planId`, `dayOfWeek`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `demo_bookings` (
    `id` VARCHAR(191) NOT NULL,
    `customerName` VARCHAR(191) NOT NULL,
    `phone` VARCHAR(191) NOT NULL,
    `address` TEXT NOT NULL,
    `foodPreference` VARCHAR(191) NOT NULL,
    `meal` VARCHAR(191) NOT NULL,
    `deliveryDate` VARCHAR(191) NOT NULL,
    `timeSlot` VARCHAR(191) NOT NULL,
    `amountPaise` INTEGER NOT NULL,
    `menuSnapshot` TEXT NOT NULL,
    `status` VARCHAR(191) NOT NULL DEFAULT 'PENDING',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `demo_bookings_phone_deliveryDate_meal_key`(`phone`, `deliveryDate`, `meal`),
    INDEX `demo_bookings_phone_idx`(`phone`),
    INDEX `demo_bookings_customerName_idx`(`customerName`),
    INDEX `demo_bookings_status_deliveryDate_idx`(`status`, `deliveryDate`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `plan_nonveg_dishes` ADD CONSTRAINT `plan_nonveg_dishes_planId_fkey` FOREIGN KEY (`planId`) REFERENCES `subscription_plans`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
