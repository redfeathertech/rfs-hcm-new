-- AlterTable
ALTER TABLE `Employee` ADD COLUMN `excludeFromPayroll` BOOLEAN NOT NULL DEFAULT false;

-- Syed Muhammad Waqar (108) and Muhammad Ahsan (117) are settled outside the payroll.
UPDATE `Employee` SET `excludeFromPayroll` = true WHERE `employeeCode` IN ('108', '117');
