-- CreateTable
CREATE TABLE `SalesMonthRate` (
    `month` VARCHAR(7) NOT NULL,
    `gbpRate` DECIMAL(16, 8) NOT NULL,
    `eurRate` DECIMAL(16, 8) NOT NULL,
    `source` VARCHAR(80) NULL,
    `updatedById` VARCHAR(191) NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`month`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- ECB monthly averages (USD per 1 GBP / EUR); December onwards uses the Exchange rates panel.
INSERT INTO `SalesMonthRate` (`month`, `gbpRate`, `eurRate`, `source`, `updatedAt`) VALUES
  ('2026-08', 1.3542, 1.1593, 'ECB monthly average', NOW(3)),
  ('2026-09', 1.3417, 1.1513, 'ECB monthly average', NOW(3)),
  ('2026-10', 1.3291, 1.1202, 'ECB monthly average', NOW(3)),
  ('2026-11', 1.3245, 1.1064, 'ECB monthly average', NOW(3));
