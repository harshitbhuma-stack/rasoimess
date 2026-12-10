-- Customer account control and vacation holds. TiDB Cloud / MySQL.
ALTER TABLE `customers`
  ADD COLUMN `planKind` VARCHAR(191) NOT NULL DEFAULT 'MONTHLY',
  ADD COLUMN `paymentStatus` VARCHAR(191) NOT NULL DEFAULT 'UNSET',
  ADD COLUMN `billedAmountPaise` INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN `serviceStartDate` DATETIME(3) NULL,
  ADD COLUMN `pausedAt` DATETIME(3) NULL,
  ADD COLUMN `pauseNote` TEXT NULL,
  ADD COLUMN `resumedAt` DATETIME(3) NULL;

CREATE TABLE `vacation_requests` (
  `id` VARCHAR(191) NOT NULL,
  `customerId` VARCHAR(191) NOT NULL,
  `startDate` VARCHAR(191) NOT NULL,
  `endDate` VARCHAR(191) NOT NULL,
  `reason` TEXT NULL,
  `status` VARCHAR(191) NOT NULL DEFAULT 'PENDING',
  `source` VARCHAR(191) NOT NULL DEFAULT 'CUSTOMER',
  `reviewedBy` VARCHAR(191) NULL,
  `reviewNote` TEXT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  INDEX `vacation_requests_customerId_status_idx`(`customerId`, `status`),
  INDEX `vacation_requests_status_startDate_endDate_idx`(`status`, `startDate`, `endDate`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `vacation_requests`
  ADD CONSTRAINT `vacation_requests_customerId_fkey`
  FOREIGN KEY (`customerId`) REFERENCES `customers`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
