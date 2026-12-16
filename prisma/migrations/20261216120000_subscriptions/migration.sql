-- CreateTable
CREATE TABLE `Subscription` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `category` VARCHAR(20) NOT NULL,
    `plan` VARCHAR(160) NULL,
    `accountEmail` VARCHAR(160) NULL,
    `website` VARCHAR(200) NULL,
    `purchasedOn` DATE NULL,
    `renewsOn` DATE NULL,
    `cycle` VARCHAR(20) NOT NULL,
    `autoRenew` BOOLEAN NOT NULL DEFAULT false,
    `cost` DECIMAL(14, 2) NULL,
    `currency` VARCHAR(3) NOT NULL DEFAULT 'USD',
    `cardName` VARCHAR(80) NULL,
    `cardLast4` VARCHAR(4) NULL,
    `notes` VARCHAR(1000) NULL,
    `cancelledAt` DATETIME(3) NULL,
    `createdById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `Subscription_cancelledAt_renewsOn_idx`(`cancelledAt`, `renewsOn`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- The Manager role sees and manages Billing (Super Admin already has every permission).
UPDATE `Role` SET `permissions` = JSON_ARRAY_APPEND(`permissions`, '$', 'subscription.read:all', '$', 'subscription.manage:all')
WHERE `key` = 'MANAGER' AND JSON_SEARCH(`permissions`, 'one', 'subscription.read:all') IS NULL;
