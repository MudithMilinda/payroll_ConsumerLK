-- phpMyAdmin SQL Dump
-- version 5.2.1
-- https://www.phpmyadmin.net/
--
-- Host: 127.0.0.1
-- Generation Time: Apr 28, 2026 at 12:10 PM
-- Server version: 10.4.32-MariaDB
-- PHP Version: 8.2.12

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";


/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;

--
-- Database: `payrolldb`
--

-- --------------------------------------------------------

--
-- Table structure for table `advance_option`
--

CREATE TABLE `advance_option` (
  `id` int(10) UNSIGNED NOT NULL,
  `name` varchar(100) NOT NULL,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NULL DEFAULT NULL ON UPDATE current_timestamp(),
  `created_by` int(10) UNSIGNED DEFAULT NULL,
  `updated_by` int(10) UNSIGNED DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `advance_payments`
--

CREATE TABLE `advance_payments` (
  `id` int(11) NOT NULL,
  `employee_id` int(11) NOT NULL,
  `advance_option_id` int(11) NOT NULL,
  `payment_date` date NOT NULL,
  `amount` decimal(10,2) NOT NULL,
  `description` text DEFAULT NULL,
  `created_by` int(11) DEFAULT NULL,
  `updated_by` int(11) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `month_year` date DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;

-- --------------------------------------------------------

--
-- Table structure for table `allowances`
--

CREATE TABLE `allowances` (
  `id` int(11) NOT NULL,
  `employee_id` int(11) NOT NULL,
  `allowance_option_id` int(11) NOT NULL,
  `amount` int(11) NOT NULL,
  `start_date` date NOT NULL,
  `description` varchar(250) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `created_by` int(11) DEFAULT NULL,
  `updated_by` int(11) DEFAULT NULL,
  `month_year` date DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;

-- --------------------------------------------------------

--
-- Table structure for table `allowance_options`
--

CREATE TABLE `allowance_options` (
  `id` int(11) NOT NULL,
  `name` varchar(100) NOT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  `updated_at` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `created_by` int(11) DEFAULT NULL,
  `updated_by` int(11) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;

-- --------------------------------------------------------

--
-- Table structure for table `allowance_rules`
--

CREATE TABLE `allowance_rules` (
  `id` int(11) NOT NULL,
  `name` varchar(255) NOT NULL,
  `type` enum('Fixed','Attendance Based','Tier Based','Conditional') NOT NULL,
  `applies_to` enum('All Employees','Employee Type','Selected Employees') NOT NULL,
  `employee_type_id` int(11) DEFAULT NULL,
  `min_days` int(11) DEFAULT 0,
  `require_full_attendance` tinyint(1) DEFAULT 0,
  `fixed_amount` decimal(10,2) DEFAULT 0.00,
  `active` tinyint(1) DEFAULT 1,
  `created_by` int(11) DEFAULT NULL,
  `updated_by` int(11) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `effective_from` date DEFAULT NULL,
  `effective_to` date DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;

--
-- Dumping data for table `allowance_rules`
--

INSERT INTO `allowance_rules` (`id`, `name`, `type`, `applies_to`, `employee_type_id`, `min_days`, `require_full_attendance`, `fixed_amount`, `active`, `created_by`, `updated_by`, `created_at`, `updated_at`, `effective_from`, `effective_to`) VALUES
(2, 'meal', 'Attendance Based', 'All Employees', NULL, 0, 0, 400.00, 1, 1, 1, '2026-02-27 11:25:19', '2026-02-27 11:25:39', '2026-01-01', NULL),
(3, 'production', 'Tier Based', 'All Employees', NULL, 10, 0, 0.00, 1, 1, 1, '2026-03-05 10:39:43', '2026-03-05 10:39:43', '2026-01-01', NULL);

-- --------------------------------------------------------

--
-- Table structure for table `allowance_rule_employees`
--

CREATE TABLE `allowance_rule_employees` (
  `id` int(11) NOT NULL,
  `rule_id` int(11) NOT NULL,
  `employee_id` int(11) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;

-- --------------------------------------------------------

--
-- Table structure for table `allowance_rule_employee_types`
--

CREATE TABLE `allowance_rule_employee_types` (
  `id` int(11) NOT NULL,
  `rule_id` int(11) NOT NULL,
  `employee_type_id` int(11) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;

-- --------------------------------------------------------

--
-- Table structure for table `allowance_rule_tiers`
--

CREATE TABLE `allowance_rule_tiers` (
  `id` int(11) NOT NULL,
  `rule_id` int(11) NOT NULL,
  `min_days` int(11) NOT NULL,
  `amount` decimal(10,2) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;

--
-- Dumping data for table `allowance_rule_tiers`
--

INSERT INTO `allowance_rule_tiers` (`id`, `rule_id`, `min_days`, `amount`, `created_at`) VALUES
(4, 3, 10, 220.00, '2026-03-05 10:39:43'),
(5, 3, 11, 230.00, '2026-03-05 10:39:43');

-- --------------------------------------------------------

--
-- Table structure for table `attendance`
--

CREATE TABLE `attendance` (
  `id` int(11) NOT NULL,
  `employee_id` int(11) NOT NULL,
  `shift_id` int(11) DEFAULT NULL,
  `date` date NOT NULL,
  `clock_in` datetime DEFAULT NULL,
  `clock_out` datetime DEFAULT NULL,
  `work_hours` time DEFAULT NULL,
  `overtime_hours` time DEFAULT NULL,
  `late_minutes` int(11) DEFAULT 0,
  `early_leave_minutes` int(11) DEFAULT 0,
  `is_absent` tinyint(1) DEFAULT 0,
  `note` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `created_by` int(11) DEFAULT NULL,
  `updated_by` int(11) DEFAULT NULL,
  `month_year` date DEFAULT NULL,
  `shift_sequence` tinyint(4) DEFAULT 1,
  `source_type` enum('manual','biometric','adjustment') DEFAULT 'manual',
  `attendance_status` enum('present','absent','half_day','incomplete','conflict','unscheduled') DEFAULT 'present',
  `processed_at` datetime DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;

--
-- Dumping data for table `attendance`
--

INSERT INTO `attendance` (`id`, `employee_id`, `shift_id`, `date`, `clock_in`, `clock_out`, `work_hours`, `overtime_hours`, `late_minutes`, `early_leave_minutes`, `is_absent`, `note`, `created_at`, `updated_at`, `created_by`, `updated_by`, `month_year`, `shift_sequence`, `source_type`, `attendance_status`, `processed_at`) VALUES
(1, 20, 5, '2026-04-18', '2026-04-18 15:25:39', NULL, '00:00:00', '00:00:00', 0, 0, 0, NULL, '2026-04-18 09:54:34', '2026-04-18 09:54:34', NULL, NULL, '2026-04-01', 1, 'biometric', 'incomplete', NULL),
(2, 22, 6, '2026-04-06', '2026-04-06 08:00:00', '2026-04-06 17:44:00', '09:44:00', '00:44:00', 0, 0, 0, NULL, '2026-04-21 05:14:54', '2026-04-28 03:53:15', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(3, 22, 6, '2026-04-07', '2026-04-07 08:45:00', '2026-04-07 18:46:00', '10:01:00', '01:46:00', 30, 0, 0, NULL, '2026-04-21 05:16:19', '2026-04-21 05:16:19', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(4, 22, 6, '2026-04-08', '2026-04-08 07:46:00', '2026-04-08 18:46:00', '11:00:00', '01:46:00', 0, 0, 0, NULL, '2026-04-21 05:16:32', '2026-04-21 05:16:32', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(5, 22, 6, '2026-04-09', '2026-04-09 08:05:00', '2026-04-09 18:51:00', '10:46:00', '01:51:00', 0, 0, 0, NULL, '2026-04-21 05:21:46', '2026-04-21 05:21:46', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(6, 22, 6, '2026-04-10', '2026-04-10 08:00:00', '2026-04-10 17:00:00', '09:00:00', '00:00:00', 0, 0, 0, NULL, '2026-04-21 05:25:15', '2026-04-21 05:25:15', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(7, 22, 6, '2026-04-11', '2026-04-11 08:00:00', '2026-04-11 18:58:00', '10:58:00', '05:58:00', 0, 0, 0, NULL, '2026-04-21 05:28:06', '2026-04-21 06:31:16', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(8, 22, 6, '2026-04-12', '2026-04-12 08:00:00', '2026-04-12 19:00:00', '11:00:00', '11:00:00', 0, 0, 0, NULL, '2026-04-21 05:28:20', '2026-04-21 05:28:20', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(9, 22, 6, '2026-04-13', '2026-04-13 08:00:00', '2026-04-13 19:00:00', '11:00:00', '02:00:00', 0, 0, 0, NULL, '2026-04-21 05:29:27', '2026-04-21 05:29:27', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(10, 22, 6, '2026-04-15', '2026-04-15 08:00:00', '2026-04-15 18:59:00', '10:59:00', '01:59:00', 0, 0, 0, NULL, '2026-04-21 05:29:44', '2026-04-21 05:29:44', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(11, 22, 6, '2026-04-16', '2026-04-16 09:16:00', '2026-04-16 18:17:00', '09:01:00', '01:17:00', 61, 0, 0, NULL, '2026-04-21 05:47:07', '2026-04-21 05:47:07', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(12, 22, 6, '2026-04-14', '2026-04-14 08:00:00', '2026-04-14 17:00:00', '09:00:00', '09:00:00', 0, 0, 0, NULL, '2026-04-21 05:48:23', '2026-04-21 05:48:23', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(13, 22, 6, '2026-04-18', '2026-04-18 08:00:00', '2026-04-18 17:35:00', '09:35:00', '04:35:00', 0, 0, 0, NULL, '2026-04-21 05:59:44', '2026-04-21 05:59:44', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(14, 22, 6, '2026-04-19', '2026-04-19 08:01:00', '2026-04-19 17:36:00', '09:35:00', '09:35:00', 0, 0, 0, NULL, '2026-04-21 06:00:51', '2026-04-21 06:00:51', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(15, 22, 6, '2026-04-20', '2026-04-20 08:31:00', '2026-04-20 20:32:00', '12:01:00', '03:32:00', 16, 0, 0, NULL, '2026-04-21 06:04:15', '2026-04-21 06:04:15', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(16, 22, 6, '2026-04-21', '2026-04-21 08:02:00', '2026-04-21 20:35:00', '12:33:00', '03:35:00', 0, 0, 0, NULL, '2026-04-21 06:05:54', '2026-04-21 06:05:54', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(17, 22, 6, '2026-05-05', '2026-05-05 08:00:00', '2026-05-05 17:44:00', '09:44:00', '00:44:00', 0, 0, 0, NULL, '2026-04-21 06:09:28', '2026-04-21 06:09:28', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(18, 22, 6, '2026-05-04', '2026-05-04 07:00:00', '2026-05-04 18:00:00', '11:00:00', '01:00:00', 0, 0, 0, NULL, '2026-04-21 06:10:02', '2026-04-21 06:10:02', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(19, 22, 6, '2026-04-22', '2026-04-22 08:03:00', '2026-04-22 17:47:00', '09:44:00', '00:47:00', 0, 0, 0, NULL, '2026-04-21 06:13:02', '2026-04-21 06:13:02', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(20, 22, 6, '2026-04-23', '2026-04-23 08:43:00', '2026-04-23 19:43:00', '11:00:00', '02:43:00', 28, 0, 0, NULL, '2026-04-21 06:13:21', '2026-04-21 06:13:21', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(21, 22, 6, '2026-04-26', '2026-04-26 08:00:00', '2026-04-26 18:00:00', '10:00:00', '10:00:00', 0, 0, 0, NULL, '2026-04-21 06:16:05', '2026-04-21 06:16:05', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(22, 22, 6, '2026-04-27', '2026-04-27 08:03:00', '2026-04-27 17:46:00', '09:43:00', '00:46:00', 0, 0, 0, NULL, '2026-04-21 06:16:26', '2026-04-21 06:16:26', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(23, 22, 6, '2026-04-28', '2026-04-28 08:46:00', '2026-04-28 17:48:00', '09:02:00', '00:48:00', 31, 0, 0, NULL, '2026-04-21 06:18:59', '2026-04-21 06:18:59', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(24, 22, 6, '2026-04-29', '2026-04-29 08:49:00', '2026-04-29 17:50:00', '09:01:00', '00:50:00', 34, 0, 0, NULL, '2026-04-21 06:20:12', '2026-04-21 06:20:12', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(25, 22, 6, '2026-04-30', '2026-04-30 07:50:00', '2026-04-30 17:50:00', '10:00:00', '00:50:00', 0, 0, 0, NULL, '2026-04-21 06:20:28', '2026-04-21 06:20:28', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(26, 22, 6, '2026-05-01', '2026-05-01 07:50:00', '2026-05-01 19:50:00', '12:00:00', '12:00:00', 0, 0, 0, NULL, '2026-04-21 06:20:47', '2026-04-21 06:20:47', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(27, 22, 6, '2026-05-02', '2026-05-02 07:50:00', '2026-05-02 17:50:00', '10:00:00', '10:00:00', 0, 0, 0, NULL, '2026-04-21 06:21:03', '2026-04-21 06:21:03', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(28, 22, 6, '2026-05-03', '2026-05-03 08:03:00', '2026-05-03 17:53:00', '09:50:00', '09:50:00', 0, 0, 0, NULL, '2026-04-21 06:25:16', '2026-04-21 06:25:16', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(29, 20, 5, '2026-04-24', '2026-04-24 07:46:00', '2026-04-24 18:46:00', '11:00:00', '00:00:00', 31, 14, 0, NULL, '2026-04-21 07:16:44', '2026-04-21 07:16:44', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(32, 20, 5, '2026-04-23', NULL, NULL, '00:00:00', '00:00:00', 0, 0, 1, NULL, '2026-04-21 07:20:03', '2026-04-21 07:20:03', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(33, 23, 6, '2026-04-06', '2026-04-06 08:00:00', '2026-04-06 17:00:00', '09:00:00', '00:00:00', 0, 0, 0, 'Regular shift', '2026-04-21 07:51:30', '2026-04-21 07:51:30', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(34, 23, 6, '2026-04-07', '2026-04-07 08:00:00', '2026-04-07 17:00:00', '09:00:00', '00:00:00', 0, 0, 0, 'Regular shift', '2026-04-21 07:51:30', '2026-04-21 07:51:30', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(35, 23, 6, '2026-04-08', '2026-04-08 08:00:00', '2026-04-08 17:00:00', '09:00:00', '00:00:00', 0, 0, 0, 'Regular shift', '2026-04-21 07:51:30', '2026-04-21 07:51:30', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(36, 23, 6, '2026-04-09', '2026-04-09 08:00:00', '2026-04-09 17:00:00', '09:00:00', '00:00:00', 0, 0, 0, 'Regular shift', '2026-04-21 07:51:30', '2026-04-21 07:51:30', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(37, 23, 6, '2026-04-10', '2026-04-10 08:00:00', '2026-04-10 17:00:00', '09:00:00', '00:00:00', 0, 0, 0, 'Regular shift', '2026-04-21 07:51:30', '2026-04-21 07:51:30', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(38, 23, 6, '2026-04-11', '2026-04-11 08:00:00', '2026-04-11 17:00:00', '09:00:00', '04:00:00', 0, 0, 0, 'Regular shift', '2026-04-21 07:51:30', '2026-04-21 07:51:30', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(39, 23, 6, '2026-04-12', '2026-04-12 08:00:00', '2026-04-12 17:00:00', '09:00:00', '09:00:00', 0, 0, 0, 'Regular shift', '2026-04-21 07:51:30', '2026-04-21 07:51:30', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(40, 23, 6, '2026-04-13', '2026-04-13 08:00:00', '2026-04-13 17:00:00', '09:00:00', '00:00:00', 0, 0, 0, 'Regular shift', '2026-04-21 07:51:30', '2026-04-21 07:51:30', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(41, 23, 6, '2026-04-14', '2026-04-14 08:00:00', '2026-04-14 17:00:00', '09:00:00', '09:00:00', 0, 0, 0, 'Regular shift', '2026-04-21 07:51:30', '2026-04-21 07:51:30', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(42, 23, 6, '2026-04-15', '2026-04-15 08:00:00', '2026-04-15 17:00:00', '09:00:00', '00:00:00', 0, 0, 0, 'Regular shift', '2026-04-21 07:51:30', '2026-04-21 07:51:30', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(43, 23, 6, '2026-04-16', '2026-04-16 08:00:00', '2026-04-16 17:00:00', '09:00:00', '00:00:00', 0, 0, 0, 'Regular shift', '2026-04-21 07:51:30', '2026-04-21 07:51:30', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(44, 23, 6, '2026-04-17', '2026-04-17 08:00:00', '2026-04-17 17:00:00', '09:00:00', '00:00:00', 0, 0, 0, 'Regular shift', '2026-04-21 07:51:30', '2026-04-21 07:51:30', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(45, 23, 6, '2026-04-18', '2026-04-18 08:00:00', '2026-04-18 17:00:00', '09:00:00', '04:00:00', 0, 0, 0, 'Regular shift', '2026-04-21 07:51:30', '2026-04-21 07:51:30', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(46, 23, 6, '2026-04-19', '2026-04-19 08:00:00', '2026-04-19 17:00:00', '09:00:00', '09:00:00', 0, 0, 0, 'Regular shift', '2026-04-21 07:51:30', '2026-04-21 07:51:30', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(47, 23, 6, '2026-04-20', '2026-04-20 08:00:00', '2026-04-20 17:00:00', '09:00:00', '00:00:00', 0, 0, 0, 'Regular shift', '2026-04-21 07:51:30', '2026-04-21 07:51:30', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(48, 23, 6, '2026-04-21', '2026-04-21 08:00:00', '2026-04-21 17:00:00', '09:00:00', '00:00:00', 0, 0, 0, 'Regular shift', '2026-04-21 07:51:30', '2026-04-21 07:51:30', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(49, 23, 6, '2026-04-22', '2026-04-22 08:00:00', '2026-04-22 17:00:00', '09:00:00', '00:00:00', 0, 0, 0, 'Regular shift', '2026-04-21 07:51:30', '2026-04-21 07:51:30', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(50, 23, 6, '2026-04-23', '2026-04-23 08:00:00', '2026-04-23 17:00:00', '09:00:00', '00:00:00', 0, 0, 0, 'Regular shift', '2026-04-21 07:51:30', '2026-04-21 07:51:30', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(51, 23, 6, '2026-04-24', '2026-04-24 08:00:00', '2026-04-24 17:00:00', '09:00:00', '00:00:00', 0, 0, 0, 'Regular shift', '2026-04-21 07:51:30', '2026-04-21 07:51:30', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(52, 23, 6, '2026-04-25', '2026-04-25 08:00:00', '2026-04-25 17:00:00', '09:00:00', '04:00:00', 0, 0, 0, 'Regular shift', '2026-04-21 07:51:30', '2026-04-21 07:51:30', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(53, 23, 6, '2026-04-26', '2026-04-26 08:00:00', '2026-04-26 17:00:00', '09:00:00', '09:00:00', 0, 0, 0, 'Regular shift', '2026-04-21 07:51:30', '2026-04-21 07:51:30', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(54, 23, 6, '2026-04-27', '2026-04-27 08:00:00', '2026-04-27 17:00:00', '09:00:00', '00:00:00', 0, 0, 0, 'Regular shift', '2026-04-21 07:51:30', '2026-04-21 07:51:30', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(55, 23, 6, '2026-04-28', '2026-04-28 08:00:00', '2026-04-28 17:00:00', '09:00:00', '00:00:00', 0, 0, 0, 'Regular shift', '2026-04-21 07:51:30', '2026-04-21 07:51:30', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(56, 23, 6, '2026-04-29', '2026-04-29 08:00:00', '2026-04-29 17:00:00', '09:00:00', '00:00:00', 0, 0, 0, 'Regular shift', '2026-04-21 07:51:30', '2026-04-21 07:51:30', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(59, 23, 6, '2026-05-02', '2026-05-02 08:00:00', '2026-05-02 17:00:00', '09:00:00', '09:00:00', 0, 0, 0, 'Regular shift', '2026-04-21 07:51:31', '2026-04-21 07:51:31', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(60, 23, 6, '2026-05-03', '2026-05-03 08:00:00', '2026-05-03 17:00:00', '09:00:00', '09:00:00', 0, 0, 0, 'Regular shift', '2026-04-21 07:51:31', '2026-04-21 07:51:31', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(61, 23, 6, '2026-05-04', '2026-05-04 08:00:00', '2026-05-04 17:00:00', '09:00:00', '00:00:00', 0, 0, 0, 'Regular shift', '2026-04-21 07:51:31', '2026-04-21 07:51:31', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(62, 23, 6, '2026-05-05', '2026-05-05 08:00:00', '2026-05-05 17:00:00', '09:00:00', '00:00:00', 0, 0, 0, 'Regular shift', '2026-04-21 07:51:31', '2026-04-21 07:51:31', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(63, 23, 4, '2026-04-06', '2026-04-06 19:00:00', '2026-04-07 02:00:00', '07:00:00', '00:00:00', 0, 0, 0, 'Night shift', '2026-04-21 08:46:38', '2026-04-21 08:46:38', 1, 1, '2026-05-01', 2, 'manual', 'present', NULL),
(64, 23, 4, '2026-04-07', '2026-04-07 19:00:00', '2026-04-08 02:00:00', '07:00:00', '00:00:00', 0, 0, 0, 'Night shift', '2026-04-21 08:46:38', '2026-04-21 08:46:38', 1, 1, '2026-05-01', 2, 'manual', 'present', NULL),
(65, 23, 4, '2026-04-08', '2026-04-08 19:00:00', '2026-04-09 02:00:00', '07:00:00', '00:00:00', 0, 0, 0, 'Night shift', '2026-04-21 08:46:38', '2026-04-21 08:46:38', 1, 1, '2026-05-01', 2, 'manual', 'present', NULL),
(66, 23, 4, '2026-04-09', '2026-04-09 19:00:00', '2026-04-10 02:00:00', '07:00:00', '00:00:00', 0, 0, 0, 'Night shift', '2026-04-21 08:46:38', '2026-04-21 08:46:38', 1, 1, '2026-05-01', 2, 'manual', 'present', NULL),
(67, 23, 4, '2026-04-10', '2026-04-10 19:00:00', '2026-04-11 02:00:00', '07:00:00', '00:00:00', 0, 0, 0, 'Night shift', '2026-04-21 08:46:38', '2026-04-21 08:46:38', 1, 1, '2026-05-01', 2, 'manual', 'present', NULL),
(68, 23, 4, '2026-04-11', '2026-04-11 19:00:00', '2026-04-12 02:00:00', '07:00:00', '07:00:00', 0, 0, 0, 'Night shift', '2026-04-21 08:46:38', '2026-04-21 08:46:38', 1, 1, '2026-05-01', 2, 'manual', 'present', NULL),
(69, 23, 4, '2026-04-12', '2026-04-12 19:00:00', '2026-04-13 02:00:00', '07:00:00', '07:00:00', 0, 0, 0, 'Night shift', '2026-04-21 08:46:38', '2026-04-21 08:46:38', 1, 1, '2026-05-01', 2, 'manual', 'present', NULL),
(70, 23, 4, '2026-04-13', '2026-04-13 19:00:00', '2026-04-14 02:00:00', '07:00:00', '00:00:00', 0, 0, 0, 'Night shift', '2026-04-21 08:46:38', '2026-04-21 08:46:38', 1, 1, '2026-05-01', 2, 'manual', 'present', NULL),
(71, 23, 4, '2026-04-14', '2026-04-14 19:00:00', '2026-04-15 02:00:00', '07:00:00', '07:00:00', 0, 0, 0, 'Night shift', '2026-04-21 08:46:38', '2026-04-21 08:46:38', 1, 1, '2026-05-01', 2, 'manual', 'present', NULL),
(72, 23, 4, '2026-04-15', '2026-04-15 19:00:00', '2026-04-16 02:00:00', '07:00:00', '00:00:00', 0, 0, 0, 'Night shift', '2026-04-21 08:46:38', '2026-04-21 08:46:38', 1, 1, '2026-05-01', 2, 'manual', 'present', NULL),
(73, 23, 4, '2026-04-16', '2026-04-16 19:00:00', '2026-04-17 02:00:00', '07:00:00', '00:00:00', 0, 0, 0, 'Night shift', '2026-04-21 08:46:38', '2026-04-21 08:46:38', 1, 1, '2026-05-01', 2, 'manual', 'present', NULL),
(74, 23, 4, '2026-04-17', '2026-04-17 19:00:00', '2026-04-18 02:00:00', '07:00:00', '00:00:00', 0, 0, 0, 'Night shift', '2026-04-21 08:46:38', '2026-04-21 08:46:38', 1, 1, '2026-05-01', 2, 'manual', 'present', NULL),
(75, 23, 4, '2026-04-18', '2026-04-18 19:00:00', '2026-04-19 02:00:00', '07:00:00', '07:00:00', 0, 0, 0, 'Night shift', '2026-04-21 08:46:38', '2026-04-21 08:46:38', 1, 1, '2026-05-01', 2, 'manual', 'present', NULL),
(76, 23, 4, '2026-04-19', '2026-04-19 19:00:00', '2026-04-20 02:00:00', '07:00:00', '07:00:00', 0, 0, 0, 'Night shift', '2026-04-21 08:46:38', '2026-04-21 08:46:38', 1, 1, '2026-05-01', 2, 'manual', 'present', NULL),
(77, 23, 4, '2026-04-20', '2026-04-20 19:00:00', '2026-04-21 02:00:00', '07:00:00', '00:00:00', 0, 0, 0, 'Night shift', '2026-04-21 08:46:38', '2026-04-21 08:46:38', 1, 1, '2026-05-01', 2, 'manual', 'present', NULL),
(78, 23, 4, '2026-04-21', '2026-04-21 19:00:00', '2026-04-22 02:00:00', '07:00:00', '00:00:00', 0, 0, 0, 'Night shift', '2026-04-21 08:46:38', '2026-04-21 08:46:38', 1, 1, '2026-05-01', 2, 'manual', 'present', NULL),
(79, 23, 4, '2026-04-22', '2026-04-22 19:00:00', '2026-04-23 02:00:00', '07:00:00', '00:00:00', 0, 0, 0, 'Night shift', '2026-04-21 08:46:38', '2026-04-21 08:46:38', 1, 1, '2026-05-01', 2, 'manual', 'present', NULL),
(80, 23, 4, '2026-04-23', '2026-04-23 19:00:00', '2026-04-24 02:00:00', '07:00:00', '00:00:00', 0, 0, 0, 'Night shift', '2026-04-21 08:46:38', '2026-04-21 08:46:38', 1, 1, '2026-05-01', 2, 'manual', 'present', NULL),
(81, 23, 4, '2026-04-24', '2026-04-24 19:00:00', '2026-04-25 02:00:00', '07:00:00', '00:00:00', 0, 0, 0, 'Night shift', '2026-04-21 08:46:38', '2026-04-21 08:46:38', 1, 1, '2026-05-01', 2, 'manual', 'present', NULL),
(82, 23, 4, '2026-04-25', '2026-04-25 19:00:00', '2026-04-26 02:00:00', '07:00:00', '07:00:00', 0, 0, 0, 'Night shift', '2026-04-21 08:46:38', '2026-04-21 08:46:38', 1, 1, '2026-05-01', 2, 'manual', 'present', NULL),
(83, 23, 4, '2026-04-26', '2026-04-26 19:00:00', '2026-04-27 02:00:00', '07:00:00', '07:00:00', 0, 0, 0, 'Night shift', '2026-04-21 08:46:38', '2026-04-21 08:46:38', 1, 1, '2026-05-01', 2, 'manual', 'present', NULL),
(84, 23, 4, '2026-04-27', '2026-04-27 19:00:00', '2026-04-28 02:00:00', '07:00:00', '00:00:00', 0, 0, 0, 'Night shift', '2026-04-21 08:46:38', '2026-04-21 08:46:38', 1, 1, '2026-05-01', 2, 'manual', 'present', NULL),
(85, 23, 4, '2026-04-28', '2026-04-28 19:00:00', '2026-04-29 02:00:00', '07:00:00', '00:00:00', 0, 0, 0, 'Night shift', '2026-04-21 08:46:38', '2026-04-21 08:46:38', 1, 1, '2026-05-01', 2, 'manual', 'present', NULL),
(86, 23, 4, '2026-04-29', '2026-04-29 19:00:00', '2026-04-30 02:00:00', '07:00:00', '00:00:00', 0, 0, 0, 'Night shift', '2026-04-21 08:46:38', '2026-04-21 08:46:38', 1, 1, '2026-05-01', 2, 'manual', 'present', NULL),
(90, 23, 4, '2026-05-03', '2026-05-03 19:00:00', '2026-05-04 02:00:00', '07:00:00', '07:00:00', 0, 0, 0, 'Night shift', '2026-04-21 08:46:38', '2026-04-21 08:46:38', 1, 1, '2026-05-01', 2, 'manual', 'present', NULL),
(91, 23, 4, '2026-05-04', '2026-05-04 19:00:00', '2026-05-05 02:00:00', '07:00:00', '00:00:00', 0, 0, 0, 'Night shift', '2026-04-21 08:46:38', '2026-04-21 08:46:38', 1, 1, '2026-05-01', 2, 'manual', 'present', NULL),
(92, 23, 4, '2026-05-05', '2026-05-05 19:00:00', '2026-05-06 02:00:00', '07:00:00', '00:00:00', 0, 0, 0, 'Night shift', '2026-04-21 08:46:38', '2026-04-21 08:46:38', 1, 1, '2026-05-01', 2, 'manual', 'present', NULL),
(93, 23, 6, '2026-05-01', '2026-05-01 08:33:00', '2026-05-01 18:33:00', '10:00:00', '10:00:00', 0, 0, 0, NULL, '2026-04-21 09:03:20', '2026-04-21 09:03:20', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(94, 23, 4, '2026-05-01', '2026-05-01 20:33:00', '2026-05-02 07:33:00', '11:00:00', '11:00:00', 0, 0, 0, NULL, '2026-04-21 09:03:42', '2026-04-21 09:03:42', 1, 1, '2026-05-01', 2, 'manual', 'present', NULL),
(95, 24, 6, '2026-04-06', '2026-04-06 08:35:00', '2026-04-06 17:35:00', '09:00:00', '00:35:00', 20, 0, 0, NULL, '2026-04-24 04:05:40', '2026-04-24 04:05:40', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(96, 20, 5, '2026-04-12', '2026-04-12 07:07:00', '2026-04-12 21:07:00', '14:00:00', '14:00:00', 0, 0, 0, NULL, '2026-04-27 04:37:31', '2026-04-28 03:53:19', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(97, 20, 5, '2026-04-19', '2026-04-19 07:08:00', '2026-04-19 19:08:00', '12:00:00', '12:00:00', 0, 0, 0, NULL, '2026-04-27 04:38:25', '2026-04-27 04:38:25', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(98, 20, 5, '2026-04-25', '2026-04-25 06:09:00', '2026-04-25 22:09:00', '16:00:00', '10:09:00', 0, 0, 0, NULL, '2026-04-27 04:40:08', '2026-04-27 04:40:08', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(100, 20, 5, '2026-04-26', '2026-04-26 07:38:00', '2026-04-26 19:38:00', '12:00:00', '12:00:00', 0, 0, 0, NULL, '2026-04-27 05:08:21', '2026-04-27 05:08:21', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(101, 24, 6, '2026-04-12', '2026-04-12 08:16:00', '2026-04-12 23:16:00', '15:00:00', '15:00:00', 0, 0, 0, NULL, '2026-04-27 05:46:14', '2026-04-27 05:46:14', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(102, 24, 6, '2026-04-07', '2026-04-07 08:18:00', '2026-04-07 23:18:00', '15:00:00', '06:18:00', 3, 0, 0, NULL, '2026-04-27 05:49:03', '2026-04-27 05:49:03', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(103, 1, 4, '2026-04-06', '2026-04-06 17:20:00', '2026-04-07 06:20:00', '13:00:00', '04:20:00', 0, 0, 0, NULL, '2026-04-27 09:50:52', '2026-04-28 03:53:25', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(104, 24, 6, '2026-04-08', '2026-04-08 07:32:00', '2026-04-08 17:32:00', '10:00:00', '00:32:00', 0, 0, 0, NULL, '2026-04-27 11:02:26', '2026-04-27 11:02:26', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(105, 20, 5, '2026-04-13', '2026-04-13 07:36:00', '2026-04-13 21:36:00', '14:00:00', '02:36:00', 21, 0, 0, NULL, '2026-04-27 11:06:56', '2026-04-27 11:06:56', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(106, 24, 6, '2026-04-11', '2026-04-11 07:20:00', '2026-04-11 20:20:00', '13:00:00', '07:20:00', 0, 0, 0, NULL, '2026-04-28 03:51:03', '2026-04-28 03:51:03', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(107, 24, 6, '2026-04-14', '2026-04-14 07:21:00', '2026-04-14 17:21:00', '10:00:00', '10:00:00', 0, 0, 0, NULL, '2026-04-28 03:51:52', '2026-04-28 03:51:52', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(108, 23, 4, '2026-05-02', '2026-05-02 19:22:00', '2026-05-03 09:22:00', '14:00:00', '14:00:00', 0, 0, 0, NULL, '2026-04-28 03:52:24', '2026-04-28 03:52:24', 1, 1, '2026-05-01', 2, 'manual', 'present', NULL),
(109, 20, 5, '2026-04-06', '2026-04-06 06:44:00', '2026-04-06 21:45:00', '15:01:00', '02:45:00', 0, 0, 0, NULL, '2026-04-28 04:15:08', '2026-04-28 04:15:08', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(110, 24, 6, '2026-04-13', '2026-04-13 06:21:00', '2026-04-13 19:21:00', '13:00:00', '02:21:00', 0, 0, 0, NULL, '2026-04-28 04:51:36', '2026-04-28 04:51:36', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL),
(111, 24, 6, '2026-04-10', '2026-04-10 07:22:00', '2026-04-10 19:22:00', '12:00:00', '02:22:00', 0, 0, 0, NULL, '2026-04-28 04:52:20', '2026-04-28 04:52:20', 1, 1, '2026-05-01', 1, 'manual', 'present', NULL);

-- --------------------------------------------------------

--
-- Table structure for table `attendance_day_type_summary`
--

CREATE TABLE `attendance_day_type_summary` (
  `id` int(11) NOT NULL,
  `employee_id` int(11) NOT NULL,
  `month` tinyint(4) NOT NULL COMMENT 'Salary-period month (1-12)',
  `year` smallint(6) NOT NULL COMMENT 'Salary-period year',
  `period_start` date NOT NULL COMMENT 'Salary period start date',
  `period_end` date NOT NULL COMMENT 'Salary period end date',
  `normal_days` int(11) NOT NULL DEFAULT 0 COMMENT 'Distinct present dates Mon-Sat, non-holiday',
  `normal_shifts` int(11) NOT NULL DEFAULT 0 COMMENT 'Total present shift records Mon-Sat, non-holiday',
  `sunday_days` int(11) NOT NULL DEFAULT 0 COMMENT 'Distinct present Sunday dates, non-holiday',
  `sunday_shifts` int(11) NOT NULL DEFAULT 0 COMMENT 'Total present shift records on Sundays, non-holiday',
  `holiday_days` int(11) NOT NULL DEFAULT 0 COMMENT 'Distinct present dates on public holidays',
  `holiday_shifts` int(11) NOT NULL DEFAULT 0 COMMENT 'Total present shift records on public holidays',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;

--
-- Dumping data for table `attendance_day_type_summary`
--

INSERT INTO `attendance_day_type_summary` (`id`, `employee_id`, `month`, `year`, `period_start`, `period_end`, `normal_days`, `normal_shifts`, `sunday_days`, `sunday_shifts`, `holiday_days`, `holiday_shifts`, `created_at`, `updated_at`) VALUES
(1, 24, 5, 2026, '2026-04-06', '2026-05-05', 6, 6, 1, 1, 1, 1, '2026-04-28 03:51:03', '2026-04-28 04:52:20'),
(3, 23, 5, 2026, '2026-04-06', '2026-05-05', 22, 44, 4, 8, 3, 6, '2026-04-28 03:52:24', '2026-04-28 03:52:24'),
(4, 22, 5, 2026, '2026-04-06', '2026-05-05', 20, 20, 4, 4, 3, 3, '2026-04-28 03:53:15', '2026-04-28 03:53:15'),
(5, 20, 5, 2026, '2026-04-06', '2026-05-05', 5, 5, 3, 3, 0, 0, '2026-04-28 03:53:19', '2026-04-28 04:15:08'),
(6, 1, 5, 2026, '2026-04-06', '2026-05-05', 1, 1, 0, 0, 0, 0, '2026-04-28 03:53:25', '2026-04-28 03:53:25');

-- --------------------------------------------------------

--
-- Table structure for table `attendance_raw_logs`
--

CREATE TABLE `attendance_raw_logs` (
  `id` int(11) NOT NULL,
  `machine_id` int(11) DEFAULT 1,
  `employee_id` int(11) DEFAULT NULL,
  `card_id` varchar(50) NOT NULL,
  `log_time` datetime NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `is_processed` tinyint(1) DEFAULT 0,
  `processed_at` datetime DEFAULT NULL,
  `process_status` enum('pending','processed','conflict','ignored') DEFAULT 'pending',
  `attendance_id` int(11) DEFAULT NULL,
  `shift_id` int(11) DEFAULT NULL,
  `shift_sequence` int(11) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;

--
-- Dumping data for table `attendance_raw_logs`
--

INSERT INTO `attendance_raw_logs` (`id`, `machine_id`, `employee_id`, `card_id`, `log_time`, `created_at`, `is_processed`, `processed_at`, `process_status`, `attendance_id`, `shift_id`, `shift_sequence`) VALUES
(1, 1, 20, '1', '2026-04-18 11:56:19', '2026-04-18 09:53:56', 1, '2026-04-18 15:23:56', 'processed', 1, 5, 1),
(2, 1, 20, '1', '2026-04-18 12:38:24', '2026-04-18 09:53:56', 1, '2026-04-18 15:23:56', 'processed', 1, 5, 1),
(3, 1, 20, '1', '2026-04-18 12:41:22', '2026-04-18 09:53:56', 1, '2026-04-18 15:23:56', 'processed', 1, 5, 1),
(4, 1, 20, '1', '2026-04-18 13:12:46', '2026-04-18 09:53:56', 1, '2026-04-18 15:23:56', 'processed', 1, 5, 1),
(5, 1, 20, '1', '2026-04-18 13:14:02', '2026-04-18 09:53:56', 1, '2026-04-18 15:23:56', 'processed', 1, 5, 1),
(6, 1, 20, '1', '2026-04-18 13:14:46', '2026-04-18 09:53:56', 1, '2026-04-18 15:23:56', 'processed', 1, 5, 1),
(7, 1, 20, '1', '2026-04-18 13:22:28', '2026-04-18 09:53:56', 1, '2026-04-18 15:23:56', 'processed', 1, 5, 1),
(8, 1, 20, '1', '2026-04-18 13:24:15', '2026-04-18 09:53:56', 1, '2026-04-18 15:23:56', 'processed', 1, 5, 1),
(9, 1, 20, '1', '2026-04-18 13:31:28', '2026-04-18 09:53:56', 1, '2026-04-18 15:23:56', 'processed', 1, 5, 1),
(10, 1, NULL, 'SN-1735', '2026-04-18 11:56:14', '2026-04-18 09:53:56', 0, NULL, 'pending', NULL, NULL, NULL),
(11, 1, NULL, 'SN-1742', '2026-04-18 13:22:19', '2026-04-18 09:53:56', 0, NULL, 'pending', NULL, NULL, NULL),
(12, 1, NULL, 'SN-1743', '2026-04-18 13:22:22', '2026-04-18 09:53:56', 0, NULL, 'pending', NULL, NULL, NULL),
(13, 1, NULL, 'SN-1744', '2026-04-18 13:22:26', '2026-04-18 09:53:56', 0, NULL, 'pending', NULL, NULL, NULL),
(14, 1, NULL, 'SN-1746', '2026-04-18 13:24:10', '2026-04-18 09:53:56', 0, NULL, 'pending', NULL, NULL, NULL),
(15, 1, 20, '1', '2026-04-18 15:25:39', '2026-04-18 09:54:34', 1, '2026-04-18 15:24:34', 'processed', 1, 5, 1);

-- --------------------------------------------------------

--
-- Table structure for table `attendance_sessions`
--

CREATE TABLE `attendance_sessions` (
  `id` int(11) NOT NULL,
  `employee_id` int(11) NOT NULL,
  `attendance_id` int(11) DEFAULT NULL,
  `shift_id` int(11) DEFAULT NULL,
  `shift_sequence` int(11) DEFAULT 1,
  `work_date` date NOT NULL,
  `session_in` datetime NOT NULL,
  `session_out` datetime DEFAULT NULL,
  `duration_minutes` int(11) DEFAULT 0,
  `source_type` enum('biometric','manual','adjustment') DEFAULT 'biometric',
  `status` enum('complete','incomplete','conflict') DEFAULT 'complete',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `attendance_sessions`
--

INSERT INTO `attendance_sessions` (`id`, `employee_id`, `attendance_id`, `shift_id`, `shift_sequence`, `work_date`, `session_in`, `session_out`, `duration_minutes`, `source_type`, `status`, `created_at`, `updated_at`) VALUES
(6, 20, 1, 5, 1, '2026-04-18', '2026-04-18 15:25:39', NULL, 0, 'biometric', 'incomplete', '2026-04-18 09:54:34', '2026-04-18 09:54:34');

-- --------------------------------------------------------

--
-- Table structure for table `basic_salaries`
--

CREATE TABLE `basic_salaries` (
  `id` int(11) NOT NULL,
  `employee_id` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci DEFAULT NULL,
  `basic_salary` decimal(15,2) NOT NULL,
  `has_epf` tinyint(1) NOT NULL DEFAULT 1,
  `epf_rate_employee` decimal(5,2) NOT NULL DEFAULT 8.00,
  `epf_rate_employer` decimal(5,2) NOT NULL DEFAULT 12.00,
  `has_etf` tinyint(1) NOT NULL DEFAULT 1,
  `etf_rate` decimal(5,2) NOT NULL DEFAULT 3.00,
  `effective_from` date NOT NULL,
  `effective_to` date DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `increment_amount` decimal(10,2) DEFAULT NULL,
  `increment_percentage` decimal(5,2) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `created_by` int(11) DEFAULT NULL,
  `updated_by` int(11) DEFAULT NULL,
  `salary_type` enum('Monthly','Daily','Shift','Hourly','Hybrid') DEFAULT 'Monthly',
  `daily_rate` decimal(10,2) DEFAULT 0.00,
  `shift_rate` decimal(10,2) DEFAULT 0.00,
  `hourly_rate` decimal(12,2) NOT NULL DEFAULT 0.00,
  `base_days` int(11) DEFAULT 0,
  `base_amount` decimal(10,2) DEFAULT 0.00,
  `extra_day_rate` decimal(10,2) DEFAULT 0.00
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;

--
-- Dumping data for table `basic_salaries`
--

INSERT INTO `basic_salaries` (`id`, `employee_id`, `basic_salary`, `has_epf`, `epf_rate_employee`, `epf_rate_employer`, `has_etf`, `etf_rate`, `effective_from`, `effective_to`, `notes`, `increment_amount`, `increment_percentage`, `created_at`, `updated_at`, `created_by`, `updated_by`, `salary_type`, `daily_rate`, `shift_rate`, `base_days`, `base_amount`, `extra_day_rate`) VALUES
(1, 'M001', 1000.00, 1, 8.00, 12.00, 1, 3.00, '2026-04-01', NULL, NULL, NULL, NULL, '2026-04-28 03:17:49', '2026-04-28 03:19:09', 1, 1, 'Shift', 0.00, 1000.00, 0, 0.00, 0.00),
(2, 'ME439', 1500.00, 1, 8.00, 12.00, 1, 3.00, '2026-04-01', NULL, NULL, NULL, NULL, '2026-04-28 03:18:02', '2026-04-28 03:19:14', 1, 1, 'Daily', 1500.00, 0.00, 0, 0.00, 0.00),
(3, 'ME446', 50000.00, 1, 8.00, 12.00, 1, 3.00, '2026-04-01', NULL, NULL, NULL, NULL, '2026-04-28 03:18:14', '2026-04-28 03:19:20', 1, 1, 'Monthly', 0.00, 0.00, 0, 50000.00, 0.00),
(4, 'ME675', 2000.00, 1, 8.00, 12.00, 1, 3.00, '2026-04-01', NULL, NULL, NULL, NULL, '2026-04-28 03:18:49', '2026-04-28 07:01:06', 1, 1, 'Shift', 0.00, 2000.00, 0, 0.00, 0.00),
(5, 'ME694', 2000.00, 1, 8.00, 12.00, 1, 3.00, '2026-04-01', NULL, NULL, NULL, NULL, '2026-04-28 03:19:02', '2026-04-28 03:19:02', 1, 1, 'Shift', 0.00, 2000.00, 0, 0.00, 0.00);

-- --------------------------------------------------------

--
-- Table structure for table `branches`
--

CREATE TABLE `branches` (
  `id` int(11) NOT NULL,
  `name` varchar(100) NOT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  `updated_at` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `created_by` int(11) DEFAULT NULL,
  `updated_by` int(11) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;

--
-- Dumping data for table `branches`
--

INSERT INTO `branches` (`id`, `name`, `created_at`, `updated_at`, `created_by`, `updated_by`) VALUES
(4, 'ELTORO ROOFING PRODUCTS PVT', '2026-04-09 14:25:06', '2026-04-09 14:25:06', 1, 1);

-- --------------------------------------------------------

--
-- Table structure for table `commissions`
--

CREATE TABLE `commissions` (
  `id` int(11) NOT NULL,
  `employee_id` int(11) NOT NULL,
  `commission_name` varchar(100) NOT NULL,
  `start_date` date NOT NULL,
  `amount` decimal(10,2) NOT NULL,
  `description` text DEFAULT NULL,
  `created_by` int(11) DEFAULT NULL,
  `updated_by` int(11) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `month_year` date DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;

--
-- Dumping data for table `commissions`
--

INSERT INTO `commissions` (`id`, `employee_id`, `commission_name`, `start_date`, `amount`, `description`, `created_by`, `updated_by`, `created_at`, `updated_at`, `month_year`) VALUES
(1, 22, 'commision 1', '2026-04-01', 4000.00, NULL, 1, 1, '2026-04-20 06:25:30', '2026-04-20 06:25:30', '2026-04-01'),
(2, 22, 'commision 1', '2026-04-21', 3000.00, NULL, 1, 1, '2026-04-21 06:27:38', '2026-04-21 06:27:38', '2026-05-01');

-- --------------------------------------------------------

--
-- Table structure for table `company_settings`
--

CREATE TABLE `company_settings` (
  `id` int(11) NOT NULL,
  `name` varchar(255) DEFAULT NULL,
  `page_title` varchar(255) DEFAULT NULL,
  `address` text DEFAULT NULL,
  `city` varchar(100) DEFAULT NULL,
  `state` varchar(100) DEFAULT NULL,
  `post_code` varchar(20) DEFAULT NULL,
  `country` varchar(100) DEFAULT NULL,
  `telephone` varchar(50) DEFAULT NULL,
  `email` varchar(100) DEFAULT NULL,
  `weekday_start` time DEFAULT NULL,
  `weekday_end` time DEFAULT NULL,
  `saturday_start` time DEFAULT NULL,
  `saturday_end` time DEFAULT NULL,
  `weekday_absent_amount` decimal(10,2) DEFAULT 0.00,
  `saturday_absent_amount` decimal(10,2) DEFAULT 0.00,
  `logo` varchar(255) DEFAULT NULL,
  `favicon` varchar(255) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `created_by` int(11) DEFAULT NULL,
  `updated_by` int(11) DEFAULT NULL,
  `late_calculation_type` enum('tier','rate') DEFAULT 'tier',
  `is_saturday_workday` tinyint(1) DEFAULT 0,
  `saturday_work_type` enum('full_day','half_day') DEFAULT 'half_day',
  `is_sunday_workday` tinyint(1) DEFAULT 0,
  `sunday_start` time DEFAULT '00:00:00',
  `sunday_end` time DEFAULT '00:00:00',
  `salary_start_day` tinyint(4) DEFAULT 26,
  `salary_end_day` tinyint(4) DEFAULT 25,
  `payment_date` tinyint(4) DEFAULT 30,
  `grace_period` int(11) DEFAULT 15,
  `halfday_start` time DEFAULT '13:00:00',
  `halfday_end` time DEFAULT '17:00:00',
  `halfday_deduction` decimal(10,2) DEFAULT 0.00,
  `short_leave_count` int(11) DEFAULT 2,
  `short_leave_mins` int(11) DEFAULT 90,
  `short_leave_buffer` int(11) DEFAULT 10,
  `sunday_ot_rate` decimal(5,2) DEFAULT 2.00,
  `mercantile_ot_rate` decimal(5,2) DEFAULT 2.50,
  `early_out_calculation_type` enum('rate','tier') DEFAULT 'tier' COMMENT 'Calculation method for early out: rate-based or tier-based',
  `probation_months` int(11) DEFAULT 6,
  `nopay_calculation_type` enum('absent_rate','basic_ratio') DEFAULT 'basic_ratio',
  `is_tax` tinyint(4) DEFAULT 0,
  `date_format` varchar(20) NOT NULL DEFAULT 'YYYY-MM-DD'
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;

--
-- Dumping data for table `company_settings`
--

INSERT INTO `company_settings` (`id`, `name`, `page_title`, `address`, `city`, `state`, `post_code`, `country`, `telephone`, `email`, `weekday_start`, `weekday_end`, `saturday_start`, `saturday_end`, `weekday_absent_amount`, `saturday_absent_amount`, `logo`, `favicon`, `created_at`, `updated_at`, `created_by`, `updated_by`, `late_calculation_type`, `is_saturday_workday`, `saturday_work_type`, `is_sunday_workday`, `sunday_start`, `sunday_end`, `salary_start_day`, `salary_end_day`, `payment_date`, `grace_period`, `halfday_start`, `halfday_end`, `halfday_deduction`, `short_leave_count`, `short_leave_mins`, `short_leave_buffer`, `sunday_ot_rate`, `mercantile_ot_rate`, `early_out_calculation_type`, `probation_months`, `nopay_calculation_type`, `is_tax`) VALUES
(1, 'El-Toro Roofing Products Ltd.', 'EL-TORO payroll', 'No. 752, Baseline Road, Colombo 09, Sri Lanka', 'Colombo 09', 'Western', '00090', 'Srilanka', '0112 674 212', 'info@eltoro.lk', '08:30:00', '17:30:00', '08:00:00', '13:30:00', 0.00, 0.00, 'https://payrollstoragesvg.s3.ap-southeast-1.amazonaws.com/company/logo/logo-1775717288232-985151173.png', 'https://payrollstoragesvg.s3.ap-southeast-1.amazonaws.com/company/favicon/favicon-1775717288233-283891838.png', '2025-09-17 06:20:16', '2026-04-28 07:45:55', 1, 1, 'rate', 1, 'half_day', 0, '09:00:00', '17:00:00', 6, 5, 30, 15, '13:00:00', '17:00:00', 0.00, 2, 90, 10, 2.00, 2.50, 'rate', 1, 'basic_ratio', 1);

-- --------------------------------------------------------

--
-- Table structure for table `deductions`
--

CREATE TABLE `deductions` (
  `id` int(11) NOT NULL,
  `employee_id` int(11) NOT NULL,
  `deduction_option_id` int(11) NOT NULL,
  `start_date` date NOT NULL,
  `amount` decimal(10,2) NOT NULL,
  `description` varchar(250) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `created_by` int(11) DEFAULT NULL,
  `updated_by` int(11) DEFAULT NULL,
  `month_year` date DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;

--
-- Dumping data for table `deductions`
--

INSERT INTO `deductions` (`id`, `employee_id`, `deduction_option_id`, `start_date`, `amount`, `description`, `created_at`, `updated_at`, `created_by`, `updated_by`, `month_year`) VALUES
(1, 22, 1, '2026-04-23', 10000.00, NULL, '2026-04-21 06:27:07', '2026-04-21 06:27:07', 1, 1, '2026-05-01'),
(2, 23, 2, '2026-04-22', 6000.00, NULL, '2026-04-21 09:04:55', '2026-04-21 09:04:55', 1, 1, '2026-05-01'),
(3, 20, 6, '2026-05-01', 5000.00, 'Monthly meal deduction', '2026-04-27 03:33:52', '2026-04-27 03:33:52', 1, 1, '2026-05-01');

-- --------------------------------------------------------

--
-- Table structure for table `deduction_options`
--

CREATE TABLE `deduction_options` (
  `id` int(11) NOT NULL,
  `name` varchar(100) NOT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  `updated_at` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `created_by` int(11) DEFAULT NULL,
  `updated_by` int(11) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;

--
-- Dumping data for table `deduction_options`
--

INSERT INTO `deduction_options` (`id`, `name`, `created_at`, `updated_at`, `created_by`, `updated_by`) VALUES
(1, 'Salary Advance', '2026-02-03 11:56:00', '2026-02-03 11:56:00', 1, 1),
(2, 'Meal Deduction', '2026-02-03 11:56:19', '2026-02-03 11:56:19', 1, 1),
(3, 'Loan', '2026-02-03 11:56:37', '2026-02-03 11:56:37', 1, 1),
(4, 'No Pay Allowance Deduction', '2026-02-03 11:57:20', '2026-02-03 11:57:20', 1, 1),
(5, 'EPF 8%', '2026-02-03 11:57:38', '2026-02-03 11:57:38', 1, 1),
(6, 'Stamp Duty', '2026-02-03 11:57:58', '2026-02-03 11:57:58', 1, 1);

-- --------------------------------------------------------

--
-- Table structure for table `departments`
--

CREATE TABLE `departments` (
  `id` int(11) NOT NULL,
  `name` varchar(100) NOT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  `updated_at` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `created_by` int(11) DEFAULT NULL,
  `updated_by` int(11) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;

--
-- Dumping data for table `departments`
--

INSERT INTO `departments` (`id`, `name`, `created_at`, `updated_at`, `created_by`, `updated_by`) VALUES
(6, 'LOADING', '2026-04-09 14:25:25', '2026-04-09 14:25:25', 1, 1),
(7, 'FINISHING', '2026-04-09 14:25:30', '2026-04-09 14:25:30', 1, 1),
(8, 'PACKING', '2026-04-09 14:25:32', '2026-04-09 14:25:32', 1, 1),
(9, 'MECHANICAL', '2026-04-09 14:25:37', '2026-04-09 14:25:37', 1, 1);

-- --------------------------------------------------------

--
-- Table structure for table `designations`
--

CREATE TABLE `designations` (
  `id` int(11) NOT NULL,
  `name` varchar(100) NOT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  `updated_at` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `created_by` int(11) DEFAULT NULL,
  `updated_by` int(11) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;

--
-- Dumping data for table `designations`
--

INSERT INTO `designations` (`id`, `name`, `created_at`, `updated_at`, `created_by`, `updated_by`) VALUES
(19, 'FORKLIFT DRIVER', '2026-04-09 14:26:27', '2026-04-09 14:32:24', 1, 1),
(20, 'MACHINE OPERATOR', '2026-04-09 14:26:34', '2026-04-09 14:26:34', 1, 1),
(21, 'MACHINE HELPER', '2026-04-09 14:26:43', '2026-04-09 14:26:43', 1, 1),
(22, 'PACKING MEMBER', '2026-04-09 14:27:01', '2026-04-09 14:27:01', 1, 1);

-- --------------------------------------------------------

--
-- Table structure for table `early_out_deductions`
--

CREATE TABLE `early_out_deductions` (
  `id` int(11) NOT NULL,
  `start_minutes` int(11) NOT NULL COMMENT 'Start of minutes range',
  `end_minutes` int(11) DEFAULT NULL COMMENT 'End of minutes range (NULL for infinity)',
  `amount` decimal(10,2) NOT NULL DEFAULT 0.00 COMMENT 'Deduction amount for this tier',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='Tier-based early out deduction amounts';

-- --------------------------------------------------------

--
-- Table structure for table `early_out_records`
--

CREATE TABLE `early_out_records` (
  `id` int(11) NOT NULL,
  `employee_id` int(11) NOT NULL,
  `date` date NOT NULL,
  `shift_id` int(11) DEFAULT NULL,
  `month_year` date NOT NULL COMMENT 'First day of salary period month',
  `deduction_value` decimal(10,2) DEFAULT 0.00 COMMENT 'Early leave minutes',
  `rate` decimal(10,2) DEFAULT 0.00 COMMENT 'Hourly rate for calculation',
  `amount` decimal(10,2) DEFAULT 0.00 COMMENT 'Calculated deduction amount',
  `status` enum('pending','approved','rejected') DEFAULT 'pending',
  `is_manual` tinyint(1) DEFAULT 0 COMMENT '1 if manually edited',
  `created_by` int(11) DEFAULT NULL,
  `updated_by` int(11) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='Tracks early out/early leave deductions for employees';

--
-- Dumping data for table `early_out_records`
--

INSERT INTO `early_out_records` (`id`, `employee_id`, `date`, `shift_id`, `month_year`, `deduction_value`, `rate`, `amount`, `status`, `is_manual`, `created_by`, `updated_by`, `created_at`, `updated_at`) VALUES
(3, 20, '2026-04-24', 5, '2026-04-06', 14.00, 187.50, 43.75, 'approved', 0, 1, 1, '2026-04-28 06:54:26', '2026-04-28 06:54:28');

-- --------------------------------------------------------

--
-- Table structure for table `employees`
--

CREATE TABLE `employees` (
  `id` int(11) NOT NULL,
  `title` varchar(10) DEFAULT NULL,
  `firstName` varchar(100) DEFAULT NULL,
  `lastName` varchar(100) DEFAULT NULL,
  `nickname` varchar(100) DEFAULT NULL,
  `nic` varchar(20) DEFAULT NULL,
  `phone` varchar(20) DEFAULT NULL,
  `gender` enum('Male','Female','Other') DEFAULT NULL,
  `dateOfBirth` date DEFAULT NULL,
  `email` varchar(100) DEFAULT NULL,
  `address` text DEFAULT NULL,
  `emergencyContactName` varchar(100) DEFAULT NULL,
  `emergencyContactPhone` varchar(20) DEFAULT NULL,
  `emergencyContactRelationship` varchar(50) DEFAULT NULL,
  `image` varchar(255) DEFAULT NULL,
  `employeeId` varchar(50) DEFAULT NULL,
  `epfNo` varchar(50) DEFAULT NULL,
  `branchId` int(11) DEFAULT NULL,
  `departmentId` int(11) DEFAULT NULL,
  `designationId` int(11) DEFAULT NULL,
  `staffTypeId` int(11) DEFAULT NULL,
  `paymentMethodId` int(11) DEFAULT NULL,
  `dateJoined` date DEFAULT NULL,
  `accountHolderName` varchar(100) DEFAULT NULL,
  `accountNumber` varchar(50) DEFAULT NULL,
  `bankName` varchar(100) DEFAULT NULL,
  `bankCode` varchar(20) DEFAULT NULL,
  `bankLocation` varchar(100) DEFAULT NULL,
  `documents` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `default_shift_id` int(11) DEFAULT NULL,
  `status` varchar(20) DEFAULT 'active',
  `deactivation_reason` text DEFAULT NULL,
  `deactivation_date` date DEFAULT NULL,
  `deactivation_note` text DEFAULT NULL,
  `epf_active` tinyint(1) NOT NULL DEFAULT 0,
  `salary_type` enum('Monthly','Daily','Shift','Hourly','Hybrid') DEFAULT 'Monthly' COMMENT 'Type of salary calculation for this employee',
  `card_id` varchar(50) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `employees`
--

INSERT INTO `employees` (`id`, `title`, `firstName`, `lastName`, `nic`, `phone`, `gender`, `dateOfBirth`, `email`, `address`, `emergencyContactName`, `emergencyContactPhone`, `emergencyContactRelationship`, `image`, `employeeId`, `epfNo`, `branchId`, `departmentId`, `designationId`, `staffTypeId`, `paymentMethodId`, `dateJoined`, `accountHolderName`, `accountNumber`, `bankName`, `bankCode`, `bankLocation`, `documents`, `created_at`, `updated_at`, `default_shift_id`, `status`, `deactivation_reason`, `deactivation_date`, `deactivation_note`, `epf_active`, `salary_type`, `card_id`) VALUES
(1, 'Mr.', 'Ram', 'Kumar', '199893734523', '0762436383', 'Male', '1998-03-10', 'Ram@gmail.com', '32/23 colombo 09', 'A M Kumar', '07435222111', 'parent', 'https://payrollstoragesvg.s3.ap-southeast-1.amazonaws.com/employee/profile/image-1772016291475-277619784.jpg', 'M001', '001', 1, 1, 3, 12, 1, '2025-07-14', 'Ram Kumar', '8452822', 'BOC', '002', 'Colombo 08', '[]', '2026-02-25 10:44:51', '2026-04-18 07:50:17', NULL, 'active', NULL, NULL, NULL, 1, 'Shift', NULL),
(20, 'Mr.', 'CHARITH JAYASHAN', 'ADHIKARI', '200036400502    ', '0776291905', 'Male', '2000-12-25', 'abc@439gmail.com', 'BOGAMUWA, NALLADARANKATTUWA', 'A M MAHINDARATHNA', '0776291905', 'parent', 'https://payrollstoragesvg.s3.ap-southeast-1.amazonaws.com/employee/profile/image-1775724747309-639567275.jpeg', 'ME439', '439', 4, 6, 19, NULL, 2, '2020-08-29', 'A M C J ADHIKARI', '8008894614', 'COMMERCIAL BANK', '7056', 'CHILAW', '[]', '2026-04-09 08:52:29', '2026-04-27 04:42:19', NULL, 'active', NULL, NULL, NULL, 1, 'Daily', '1'),
(22, 'Mr.', 'RAJAMANI', 'KAMALAHASAN', '790112555V', '0775580407', 'Male', '1979-01-06', 'abc446@gmail.com', 'KARATHANWILLUWA,MUNDEL', 'SHAMEENDA SHEHAN CHANCHALA', '0775580407', 'other', 'https://payrollstoragesvg.s3.ap-southeast-1.amazonaws.com/employee/profile/image-1775904992067-260035147.jpeg', 'ME446', '446', 4, 7, 20, NULL, 2, '2020-08-30', 'RAJAMANI KAMALAHASAN', '8008959489', 'COMMERCIAL ', '7010', 'PUTTALAM', '[]', '2026-04-11 10:55:26', '2026-04-21 06:29:55', NULL, 'active', NULL, NULL, NULL, 1, 'Monthly', NULL),
(23, 'Mr.', 'JANAKA SAMPATH', ' MAHENDRADASA', '901740763 V', '0705281204', 'Male', '1990-06-15', 'abc675@gmail.com', 'KOMBUTUKULIYA, BANGADENIYA', 'IMIHAMI MUDIYANSELAGE PRABHANI PRIYASADINI', '0702172081', 'spouse', 'https://payrollstoragesvg.s3.ap-southeast-1.amazonaws.com/employee/profile/image-1775906703931-156481796.jpeg', 'ME675', '675', 4, 8, 22, NULL, 2, '2021-08-23', 'N L J S MAHENDRADASA', '8012250536', 'COMMERCIAL', '7056', 'CHILAW', '[]', '2026-04-11 11:25:05', '2026-04-28 08:48:23', NULL, 'active', NULL, NULL, NULL, 1, 'Shift', NULL),
(24, 'Mr.', 'MUDIYANSELAGE CHANUKA NISHAN', ' NISHAN', '200108703032    ', '0766630190', 'Male', '2001-03-24', 'abc694@gamil.com', 'NO:225, VILPOTHA , CHILAW', 'DISSAANAYAKA MUDIYANSELAGE JAYSINGHA', '0766630190', 'parent', 'https://payrollstoragesvg.s3.ap-southeast-1.amazonaws.com/employee/profile/image-1775907194171-821993972.png', 'ME694', '694', 4, 6, 19, NULL, 2, '2026-03-27', 'D M C NISHAN', '8012443365', 'COMMERCIAL', '7056', 'CHILAW', '[]', '2026-04-11 11:33:16', '2026-04-28 07:45:08', NULL, 'active', NULL, NULL, '', 1, 'Shift', NULL);

-- --------------------------------------------------------

--
-- Table structure for table `employee_allowances`
--

CREATE TABLE `employee_allowances` (
  `id` int(11) NOT NULL,
  `employee_id` int(11) NOT NULL,
  `rule_id` int(11) NOT NULL,
  `month` date NOT NULL,
  `working_days` int(11) NOT NULL,
  `has_leave` tinyint(1) DEFAULT 0,
  `calculated_amount` decimal(10,2) NOT NULL,
  `status` enum('pending','approved','paid') DEFAULT 'pending',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;

--
-- Dumping data for table `employee_allowances`
--

INSERT INTO `employee_allowances` (`id`, `employee_id`, `rule_id`, `month`, `working_days`, `has_leave`, `calculated_amount`, `status`, `created_at`) VALUES
(755, 1, 2, '2026-05-01', 1, 0, 400.00, 'pending', '2026-04-28 08:09:47'),
(756, 20, 2, '2026-05-01', 8, 1, 1600.00, 'pending', '2026-04-28 08:09:47'),
(757, 22, 2, '2026-05-01', 27, 1, 8600.00, 'pending', '2026-04-28 08:09:47'),
(758, 23, 2, '2026-05-01', 29, 1, 9200.00, 'pending', '2026-04-28 08:09:47'),
(759, 24, 2, '2026-05-01', 8, 0, 2600.00, 'pending', '2026-04-28 08:09:47'),
(760, 22, 3, '2026-05-01', 27, 1, 6210.00, 'pending', '2026-04-28 08:09:47'),
(761, 23, 3, '2026-05-01', 29, 1, 6670.00, 'pending', '2026-04-28 08:09:47');

-- --------------------------------------------------------

--
-- Table structure for table `employee_attendance_summaries`
--

CREATE TABLE `employee_attendance_summaries` (
  `id` int(11) NOT NULL,
  `employee_id` int(11) NOT NULL,
  `month` tinyint(4) NOT NULL COMMENT '1-12',
  `year` smallint(6) NOT NULL COMMENT 'YYYY',
  `period_start` date NOT NULL,
  `period_end` date NOT NULL,
  `worked_days` int(11) DEFAULT 0,
  `worked_shifts` int(11) DEFAULT 0,
  `total_hours` decimal(10,2) DEFAULT 0.00,
  `ot_hours` decimal(10,2) DEFAULT 0.00,
  `late_minutes` int(11) DEFAULT 0,
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;

--
-- Dumping data for table `employee_attendance_summaries`
--

INSERT INTO `employee_attendance_summaries` (`id`, `employee_id`, `month`, `year`, `period_start`, `period_end`, `worked_days`, `worked_shifts`, `total_hours`, `ot_hours`, `late_minutes`, `updated_at`) VALUES
(1, 20, 4, 2026, '2026-04-01', '2026-04-30', 1, 1, 12.00, 12.00, 0, '2026-04-09 09:27:30'),
(3, 22, 5, 2026, '2026-04-06', '2026-05-05', 27, 27, 277.28, 108.93, 200, '2026-04-28 03:53:15'),
(31, 20, 5, 2026, '2026-04-06', '2026-05-05', 8, 8, 94.02, 53.50, 52, '2026-04-28 04:15:08'),
(33, 23, 5, 2026, '2026-04-06', '2026-05-05', 29, 58, 476.00, 157.00, 0, '2026-04-28 03:52:24'),
(99, 24, 5, 2026, '2026-04-06', '2026-05-05', 8, 8, 97.00, 44.47, 23, '2026-04-28 04:52:20'),
(109, 1, 5, 2026, '2026-04-06', '2026-05-05', 1, 1, 13.00, 4.33, 0, '2026-04-28 03:53:25');

-- --------------------------------------------------------

--
-- Table structure for table `employee_employee_types`
--

CREATE TABLE `employee_employee_types` (
  `id` int(11) NOT NULL,
  `employee_id` int(11) NOT NULL,
  `employee_type_id` int(11) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;

--
-- Dumping data for table `employee_employee_types`
--

INSERT INTO `employee_employee_types` (`id`, `employee_id`, `employee_type_id`, `created_at`) VALUES
(37, 1, 12, '2026-04-18 07:50:17'),
(41, 22, 3, '2026-04-21 06:29:55'),
(44, 20, 3, '2026-04-27 04:42:19'),
(51, 24, 3, '2026-04-28 07:45:08'),
(57, 23, 3, '2026-04-28 08:48:24'),
(58, 23, 6, '2026-04-28 08:48:24'),
(59, 23, 11, '2026-04-28 08:48:24'),
(60, 23, 2, '2026-04-28 08:48:24');

-- --------------------------------------------------------

--
-- Table structure for table `employee_overtimes`
--

CREATE TABLE `employee_overtimes` (
  `id` int(11) NOT NULL,
  `employeeId` int(11) NOT NULL,
  `overtimeId` int(11) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;

--
-- Dumping data for table `employee_overtimes`
--

INSERT INTO `employee_overtimes` (`id`, `employeeId`, `overtimeId`, `created_at`, `updated_at`) VALUES
(12, 22, 17, '2026-04-21 06:29:55', '2026-04-21 06:29:55'),
(13, 22, 21, '2026-04-21 06:29:55', '2026-04-21 06:29:55'),
(14, 22, 23, '2026-04-21 06:29:55', '2026-04-21 06:29:55'),
(20, 20, 22, '2026-04-27 04:42:19', '2026-04-27 04:42:19'),
(21, 20, 19, '2026-04-27 04:42:19', '2026-04-27 04:42:19'),
(22, 20, 20, '2026-04-27 04:42:19', '2026-04-27 04:42:19'),
(41, 24, 19, '2026-04-28 07:45:08', '2026-04-28 07:45:08'),
(42, 24, 20, '2026-04-28 07:45:08', '2026-04-28 07:45:08'),
(43, 24, 22, '2026-04-28 07:45:08', '2026-04-28 07:45:08'),
(44, 23, 18, '2026-04-28 08:48:23', '2026-04-28 08:48:23'),
(45, 23, 24, '2026-04-28 08:48:23', '2026-04-28 08:48:23'),
(46, 23, 25, '2026-04-28 08:48:23', '2026-04-28 08:48:23');

-- --------------------------------------------------------

--
-- Table structure for table `employee_schedules`
--

CREATE TABLE `employee_schedules` (
  `id` int(11) NOT NULL,
  `employee_id` int(11) NOT NULL,
  `shift_id` int(11) NOT NULL,
  `start_date` date NOT NULL,
  `end_date` date DEFAULT NULL,
  `is_active` tinyint(1) DEFAULT 1,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `shift_sequence` int(11) DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;

--
-- Dumping data for table `employee_schedules`
--

INSERT INTO `employee_schedules` (`id`, `employee_id`, `shift_id`, `start_date`, `end_date`, `is_active`, `created_at`, `updated_at`, `shift_sequence`) VALUES
(5, 1, 4, '2026-04-01', NULL, 1, '2026-04-09 07:03:19', '2026-04-09 07:03:19', 1),
(8, 20, 5, '2026-04-01', '2026-04-30', 1, '2026-04-09 09:22:29', '2026-04-09 09:22:29', 1),
(9, 1, 6, '2026-04-01', NULL, 1, '2026-04-18 07:42:41', '2026-04-18 07:42:41', 1),
(10, 22, 6, '2026-04-01', NULL, 1, '2026-04-21 05:11:24', '2026-04-21 05:11:24', 1),
(11, 23, 6, '2026-04-01', NULL, 1, '2026-04-21 07:43:21', '2026-04-21 07:43:21', 1),
(12, 23, 4, '2026-04-01', NULL, 1, '2026-04-21 07:43:32', '2026-04-21 07:43:32', 1),
(13, 24, 6, '2026-02-01', NULL, 1, '2026-04-24 04:05:18', '2026-04-24 04:05:18', 1);

-- --------------------------------------------------------

--
-- Table structure for table `employee_types`
--

CREATE TABLE `employee_types` (
  `id` int(11) NOT NULL,
  `name` varchar(100) NOT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  `updated_at` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `created_by` int(11) DEFAULT NULL,
  `updated_by` int(11) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;

--
-- Dumping data for table `employee_types`
--

INSERT INTO `employee_types` (`id`, `name`, `created_at`, `updated_at`, `created_by`, `updated_by`) VALUES
(1, 'Permanent', '2026-02-03 11:43:14', '2026-02-03 11:43:14', 1, 1),
(2, 'Training', '2026-02-03 11:52:11', '2026-02-03 11:52:11', 1, 1),
(3, 'Contract', '2026-02-03 11:52:18', '2026-02-03 11:52:18', 1, 1),
(4, 'Male', '2026-02-20 15:35:34', '2026-02-20 15:35:34', 1, 1),
(5, 'Female', '2026-02-20 15:35:39', '2026-02-20 15:35:39', 1, 1),
(6, 'Supervisors', '2026-02-20 15:35:57', '2026-02-20 15:35:57', 1, 1),
(7, 'Block', '2026-02-20 15:36:05', '2026-02-20 15:36:05', 1, 1),
(8, 'Block Training', '2026-02-20 15:36:22', '2026-02-20 15:36:22', 1, 1),
(9, 'Counting', '2026-02-20 15:36:36', '2026-02-20 15:36:36', 1, 1),
(11, 'Supporting', '2026-02-20 15:36:51', '2026-02-20 15:36:51', 1, 1),
(12, 'A Category', '2026-02-20 15:37:19', '2026-02-20 15:37:19', 1, 1),
(13, 'B Category', '2026-02-20 15:37:30', '2026-02-20 15:37:41', 1, 1),
(15, 'Male Supervisor', '2026-02-20 15:44:22', '2026-02-20 15:44:22', 1, 1),
(16, 'Other', '2026-02-20 15:44:36', '2026-02-20 15:44:36', 1, 1);

-- --------------------------------------------------------

--
-- Table structure for table `epf_etf_contributions`
--

CREATE TABLE `epf_etf_contributions` (
  `id` int(11) NOT NULL,
  `employee_id` int(11) NOT NULL,
  `year` int(11) NOT NULL,
  `month` int(11) NOT NULL,
  `basic_salary` decimal(10,2) DEFAULT NULL,
  `worked_days` decimal(5,2) DEFAULT NULL,
  `late_amount` decimal(10,2) DEFAULT NULL,
  `absent_amount` decimal(10,2) DEFAULT NULL,
  `contribution_base` decimal(10,2) DEFAULT NULL,
  `epf_employee` decimal(10,2) DEFAULT NULL,
  `epf_employer` decimal(10,2) DEFAULT NULL,
  `etf_employer` decimal(10,2) DEFAULT NULL,
  `net_payable` decimal(10,2) DEFAULT NULL,
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `is_manual_override` tinyint(4) NOT NULL DEFAULT 0 COMMENT '1 = manually overridden Basic Base, 0 = auto-calculated'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `epf_etf_contributions`
--

INSERT INTO `epf_etf_contributions` (`id`, `employee_id`, `year`, `month`, `basic_salary`, `worked_days`, `late_amount`, `absent_amount`, `contribution_base`, `epf_employee`, `epf_employer`, `etf_employer`, `net_payable`, `updated_at`, `is_manual_override`) VALUES
(1, 1, 2026, 5, 1000.00, 1.00, 0.00, 0.00, 1000.00, 80.00, 120.00, 30.00, 920.00, '2026-04-28 07:26:09', 0),
(2, 20, 2026, 5, 1500.00, 5.00, 0.00, 0.00, 7500.00, 600.00, 900.00, 225.00, 6900.00, '2026-04-28 07:26:09', 0),
(3, 22, 2026, 5, 50000.00, 20.00, 0.00, 3333.34, 46667.00, 3733.00, 5600.00, 1400.00, 42933.00, '2026-04-28 07:26:09', 0),
(4, 23, 2026, 5, 2000.00, 44.00, 0.00, 0.00, 88000.00, 7040.00, 10560.00, 2640.00, 80960.00, '2026-04-28 07:26:09', 0),
(5, 24, 2026, 5, 2000.00, 6.00, 0.00, 0.00, 12000.00, 960.00, 1440.00, 360.00, 11040.00, '2026-04-28 07:26:09', 0),
(276, 1, 2026, 6, 1000.00, 0.00, 0.00, 0.00, 0.00, 0.00, 0.00, 0.00, 0.00, '2026-04-28 05:09:59', 0),
(277, 20, 2026, 6, 1500.00, 0.00, 0.00, 0.00, 0.00, 0.00, 0.00, 0.00, 0.00, '2026-04-28 05:09:59', 0),
(278, 22, 2026, 6, 50000.00, 0.00, 0.00, 0.00, 50000.00, 4000.00, 6000.00, 1500.00, 46000.00, '2026-04-28 05:09:59', 0),
(279, 23, 2026, 6, 25000.00, 0.00, 0.00, 0.00, 30000.00, 2400.00, 3600.00, 900.00, 27600.00, '2026-04-28 05:09:59', 1),
(280, 24, 2026, 6, 2000.00, 0.00, 0.00, 0.00, 0.00, 0.00, 0.00, 0.00, 0.00, '2026-04-28 05:09:59', 0),
(347, 1, 2026, 4, 1000.00, 0.00, 0.00, 0.00, 0.00, 0.00, 0.00, 0.00, 0.00, '2026-04-28 05:26:44', 0),
(348, 20, 2026, 4, 1500.00, 0.00, 0.00, 0.00, 0.00, 0.00, 0.00, 0.00, 0.00, '2026-04-28 05:26:44', 0),
(349, 22, 2026, 4, 50000.00, 0.00, 0.00, 0.00, 50000.00, 4000.00, 6000.00, 1500.00, 46000.00, '2026-04-28 05:26:44', 0),
(350, 23, 2026, 4, 25000.00, 0.00, 0.00, 0.00, 25000.00, 2000.00, 3000.00, 750.00, 23000.00, '2026-04-28 05:26:44', 0),
(351, 24, 2026, 4, 2000.00, 0.00, 0.00, 0.00, 0.00, 0.00, 0.00, 0.00, 0.00, '2026-04-28 05:26:44', 0);

-- --------------------------------------------------------

--
-- Table structure for table `fingerprint_machines`
--

CREATE TABLE `fingerprint_machines` (
  `id` int(11) NOT NULL,
  `ip_address` varchar(100) NOT NULL,
  `username` varchar(100) NOT NULL,
  `password` varchar(100) NOT NULL,
  `status` enum('active','inactive') DEFAULT 'active',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;

--
-- Dumping data for table `fingerprint_machines`
--

INSERT INTO `fingerprint_machines` (`id`, `ip_address`, `username`, `password`, `status`, `created_at`) VALUES
(1, '192.168.8.104', 'admin', 'SVG@7777', 'active', '2026-03-28 07:22:40');

-- --------------------------------------------------------

--
-- Table structure for table `holiday_types`
--

CREATE TABLE `holiday_types` (
  `id` int(11) NOT NULL,
  `name` varchar(255) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `created_by` int(11) DEFAULT NULL,
  `updated_by` int(11) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;

--
-- Dumping data for table `holiday_types`
--

INSERT INTO `holiday_types` (`id`, `name`, `created_at`, `updated_at`, `created_by`, `updated_by`) VALUES
(1, 'Poya', '2026-04-03 08:41:16', '2026-04-03 08:41:16', 1, 1),
(2, 'Mercantile Holiday', '2026-04-03 08:42:01', '2026-04-03 08:42:01', 1, 1),
(3, 'National Holiday', '2026-04-03 08:43:45', '2026-04-03 08:43:45', 1, 1),
(6, 'OFF DAY', '2026-04-09 08:57:33', '2026-04-09 08:57:33', 1, 1),
(7, 'SUNDAY', '2026-04-09 08:57:43', '2026-04-09 08:57:43', 1, 1);

-- --------------------------------------------------------

--
-- Table structure for table `late_absent_records`
--

CREATE TABLE `late_absent_records` (
  `id` int(11) NOT NULL,
  `employee_id` int(11) NOT NULL,
  `date` date NOT NULL,
  `shift_id` int(11) DEFAULT NULL,
  `month_year` date NOT NULL,
  `type` enum('late','absent') NOT NULL,
  `deduction_value` decimal(10,2) NOT NULL,
  `rate` decimal(10,2) NOT NULL,
  `amount` decimal(10,2) NOT NULL,
  `status` enum('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  `created_by` int(11) DEFAULT NULL,
  `updated_by` int(11) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `is_manual` tinyint(1) DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `late_absent_records`
--

INSERT INTO `late_absent_records` (`id`, `employee_id`, `date`, `shift_id`, `month_year`, `type`, `deduction_value`, `rate`, `amount`, `status`, `created_by`, `updated_by`, `created_at`, `updated_at`, `is_manual`) VALUES
(335, 22, '2026-04-07', 6, '2026-04-06', 'late', 30.00, 208.33, 104.17, 'approved', 1, 1, '2026-04-28 06:54:14', '2026-04-28 06:54:16', 0),
(336, 22, '2026-04-16', 6, '2026-04-06', 'late', 61.00, 208.33, 211.81, 'approved', 1, 1, '2026-04-28 06:54:14', '2026-04-28 06:54:16', 0),
(337, 22, '2026-04-20', 6, '2026-04-06', 'late', 16.00, 208.33, 55.56, 'approved', 1, 1, '2026-04-28 06:54:14', '2026-04-28 06:54:16', 0),
(338, 22, '2026-04-23', 6, '2026-04-06', 'late', 28.00, 208.33, 97.22, 'approved', 1, 1, '2026-04-28 06:54:14', '2026-04-28 06:54:16', 0),
(339, 22, '2026-04-28', 6, '2026-04-06', 'late', 31.00, 208.33, 107.64, 'approved', 1, 1, '2026-04-28 06:54:14', '2026-04-28 06:54:16', 0),
(340, 22, '2026-04-29', 6, '2026-04-06', 'late', 34.00, 208.33, 118.06, 'approved', 1, 1, '2026-04-28 06:54:14', '2026-04-28 06:54:16', 0),
(341, 20, '2026-04-24', 5, '2026-04-06', 'late', 31.00, 187.50, 96.88, 'approved', 1, 1, '2026-04-28 06:54:14', '2026-04-28 06:54:16', 0),
(342, 20, '2026-04-23', 5, '2026-04-06', 'absent', 1.00, 0.00, 0.00, 'approved', 1, 1, '2026-04-28 06:54:14', '2026-04-28 06:54:16', 0),
(343, 24, '2026-04-06', 6, '2026-04-06', 'late', 20.00, 250.00, 83.33, 'approved', 1, 1, '2026-04-28 06:54:14', '2026-04-28 06:54:17', 0),
(344, 24, '2026-04-07', 6, '2026-04-06', 'late', 3.00, 250.00, 12.50, 'approved', 1, 1, '2026-04-28 06:54:14', '2026-04-28 06:54:17', 0),
(345, 20, '2026-04-13', 5, '2026-04-06', 'late', 21.00, 187.50, 65.63, 'approved', 1, 1, '2026-04-28 06:54:14', '2026-04-28 06:54:16', 0),
(346, 22, '2026-04-17', NULL, '2026-04-06', 'absent', 1.00, 0.00, 0.00, 'approved', 1, 1, '2026-04-28 06:54:14', '2026-04-28 06:54:16', 0),
(347, 20, '2026-04-20', NULL, '2026-04-06', 'absent', 1.00, 0.00, 0.00, 'approved', 1, 1, '2026-04-28 06:54:14', '2026-04-28 06:54:16', 0),
(348, 20, '2026-04-21', NULL, '2026-04-06', 'absent', 1.00, 0.00, 0.00, 'approved', 1, 1, '2026-04-28 06:54:14', '2026-04-28 06:54:16', 0),
(349, 20, '2026-04-08', NULL, '2026-04-06', 'absent', 1.00, 0.00, 0.00, 'approved', 1, 1, '2026-04-28 06:54:14', '2026-04-28 06:54:16', 0),
(350, 22, '2026-04-24', NULL, '2026-04-06', 'absent', 1.00, 1666.67, 1666.67, 'approved', 1, 1, '2026-04-28 06:54:14', '2026-04-28 06:54:16', 0),
(351, 22, '2026-04-25', NULL, '2026-04-06', 'absent', 1.00, 1666.67, 1666.67, 'approved', 1, 1, '2026-04-28 06:54:14', '2026-04-28 06:54:16', 0);

-- --------------------------------------------------------

--
-- Table structure for table `late_deductions`
--

CREATE TABLE `late_deductions` (
  `id` int(11) NOT NULL,
  `start_minutes` int(11) NOT NULL,
  `end_minutes` int(11) NOT NULL,
  `amount` decimal(10,2) NOT NULL,
  `created_by` int(11) NOT NULL,
  `updated_by` int(11) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `leaves`
--

CREATE TABLE `leaves` (
  `id` int(11) NOT NULL,
  `employee_id` int(11) NOT NULL,
  `leave_type_id` int(11) NOT NULL,
  `applied_on` date NOT NULL,
  `start_date` date NOT NULL,
  `end_date` date NOT NULL,
  `total_days` int(11) NOT NULL,
  `reason` varchar(250) DEFAULT NULL,
  `status` varchar(50) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `month_year` date DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;

--
-- Dumping data for table `leaves`
--

INSERT INTO `leaves` (`id`, `employee_id`, `leave_type_id`, `applied_on`, `start_date`, `end_date`, `total_days`, `reason`, `status`, `created_at`, `updated_at`, `month_year`) VALUES
(1, 22, 3, '2026-04-21', '2026-04-17', '2026-04-17', 1, 'medical issue', 'approved', '2026-04-21 05:49:24', '2026-04-21 07:34:29', '2026-05-01'),
(4, 20, 2, '2026-04-21', '2026-04-20', '2026-04-21', 2, 'sd', 'approved', '2026-04-21 07:36:20', '2026-04-21 07:36:25', '2026-05-01'),
(5, 23, 2, '2026-04-21', '2026-04-30', '2026-04-30', 1, 'tghtg', 'approved', '2026-04-21 09:01:48', '2026-04-21 09:01:58', '2026-05-01'),
(7, 20, 1, '2026-04-28', '2026-04-08', '2026-04-08', 1, 'zX', 'approved', '2026-04-28 03:22:08', '2026-04-28 03:22:24', '2026-05-01'),
(8, 22, 1, '2026-04-28', '2026-04-24', '2026-04-25', 2, 'dffdfd', 'approved', '2026-04-28 06:45:11', '2026-04-28 06:45:16', '2026-05-01');

-- --------------------------------------------------------

--
-- Table structure for table `leave_types`
--

CREATE TABLE `leave_types` (
  `id` int(11) NOT NULL,
  `name` varchar(100) NOT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  `updated_at` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `days` int(11) NOT NULL,
  `created_by` int(11) DEFAULT NULL,
  `updated_by` int(11) DEFAULT NULL,
  `is_prorated` tinyint(1) DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;

--
-- Dumping data for table `leave_types`
--

INSERT INTO `leave_types` (`id`, `name`, `created_at`, `updated_at`, `days`, `created_by`, `updated_by`, `is_prorated`) VALUES
(1, 'No Pay', '2026-04-07 10:16:58', '2026-04-07 12:41:55', 100, 1, 1, 0),
(2, 'Annual Leave', '2026-04-07 10:18:16', '2026-04-07 15:27:14', 0, 1, 1, 1),
(3, 'Medical Leave', '2026-04-07 10:18:28', '2026-04-07 15:26:42', 0, 1, 1, 1),
(4, 'Casual Leave', '2026-04-07 10:18:38', '2026-04-07 12:42:33', 0, 1, 1, 1);

-- --------------------------------------------------------

--
-- Table structure for table `leave_type_proration`
--

CREATE TABLE `leave_type_proration` (
  `id` int(11) NOT NULL,
  `leave_type_id` int(11) NOT NULL,
  `eligible_from_month` int(11) NOT NULL COMMENT '1=Jan, 2=Feb, ..., 12=Dec',
  `eligible_days` int(11) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;

--
-- Dumping data for table `leave_type_proration`
--

INSERT INTO `leave_type_proration` (`id`, `leave_type_id`, `eligible_from_month`, `eligible_days`, `created_at`, `updated_at`) VALUES
(1, 4, 1, 7, '2026-04-07 07:12:33', '2026-04-07 07:12:33'),
(2, 4, 2, 7, '2026-04-07 07:12:33', '2026-04-07 07:12:33'),
(3, 4, 3, 7, '2026-04-07 07:12:33', '2026-04-07 07:12:33'),
(4, 4, 4, 6, '2026-04-07 07:12:33', '2026-04-07 07:12:33'),
(5, 4, 5, 6, '2026-04-07 07:12:33', '2026-04-07 07:12:33'),
(6, 4, 6, 6, '2026-04-07 07:12:33', '2026-04-07 07:12:33'),
(7, 4, 7, 5, '2026-04-07 07:12:33', '2026-04-07 07:12:33'),
(8, 4, 8, 5, '2026-04-07 07:12:33', '2026-04-07 07:12:33'),
(9, 4, 9, 5, '2026-04-07 07:12:33', '2026-04-07 07:12:33'),
(10, 4, 10, 4, '2026-04-07 07:12:33', '2026-04-07 07:12:33'),
(11, 4, 11, 4, '2026-04-07 07:12:33', '2026-04-07 07:12:33'),
(12, 4, 12, 4, '2026-04-07 07:12:33', '2026-04-07 07:12:33'),
(13, 3, 1, 7, '2026-04-07 09:56:42', '2026-04-07 09:56:42'),
(14, 3, 2, 7, '2026-04-07 09:56:42', '2026-04-07 09:56:42'),
(15, 3, 3, 7, '2026-04-07 09:56:42', '2026-04-07 09:56:42'),
(16, 3, 4, 5, '2026-04-07 09:56:42', '2026-04-07 09:56:42'),
(17, 3, 5, 5, '2026-04-07 09:56:42', '2026-04-07 09:56:42'),
(18, 3, 6, 5, '2026-04-07 09:56:42', '2026-04-07 09:56:42'),
(19, 3, 7, 3, '2026-04-07 09:56:42', '2026-04-07 09:56:42'),
(20, 3, 8, 3, '2026-04-07 09:56:42', '2026-04-07 09:56:42'),
(21, 3, 9, 3, '2026-04-07 09:56:42', '2026-04-07 09:56:42'),
(22, 3, 10, 2, '2026-04-07 09:56:42', '2026-04-07 09:56:42'),
(23, 3, 11, 2, '2026-04-07 09:56:42', '2026-04-07 09:56:42'),
(24, 3, 12, 2, '2026-04-07 09:56:42', '2026-04-07 09:56:42'),
(25, 2, 1, 14, '2026-04-07 09:57:14', '2026-04-07 09:57:14'),
(26, 2, 2, 13, '2026-04-07 09:57:14', '2026-04-07 09:57:14'),
(27, 2, 3, 12, '2026-04-07 09:57:14', '2026-04-07 09:57:14'),
(28, 2, 4, 10, '2026-04-07 09:57:14', '2026-04-07 09:57:14'),
(29, 2, 5, 9, '2026-04-07 09:57:14', '2026-04-07 09:57:14'),
(30, 2, 6, 8, '2026-04-07 09:57:14', '2026-04-07 09:57:14'),
(31, 2, 7, 6, '2026-04-07 09:57:14', '2026-04-07 09:57:14'),
(32, 2, 8, 5, '2026-04-07 09:57:14', '2026-04-07 09:57:14'),
(33, 2, 9, 4, '2026-04-07 09:57:14', '2026-04-07 09:57:14'),
(34, 2, 10, 3, '2026-04-07 09:57:14', '2026-04-07 09:57:14'),
(35, 2, 11, 2, '2026-04-07 09:57:14', '2026-04-07 09:57:14'),
(36, 2, 12, 1, '2026-04-07 09:57:14', '2026-04-07 09:57:14');

-- --------------------------------------------------------

--
-- Table structure for table `loans`
--

CREATE TABLE `loans` (
  `id` int(11) NOT NULL,
  `employee_id` int(11) NOT NULL,
  `loanOptionId` int(11) NOT NULL,
  `loanID` varchar(250) NOT NULL,
  `loanAmount` int(11) NOT NULL,
  `installments` int(11) NOT NULL,
  `interestApplicable` varchar(50) DEFAULT NULL,
  `interestRateType` varchar(50) DEFAULT NULL,
  `interestRate` decimal(5,2) DEFAULT NULL,
  `monthlyPayment` decimal(10,2) NOT NULL,
  `finalAmount` decimal(10,2) NOT NULL,
  `requestDate` date NOT NULL,
  `applicableFrom` date NOT NULL,
  `purpose` varchar(250) DEFAULT NULL,
  `status` varchar(50) DEFAULT NULL,
  `approved_at` date DEFAULT NULL,
  `approved_by` varchar(100) DEFAULT NULL,
  `note` varchar(255) DEFAULT NULL,
  `created_by` int(11) DEFAULT NULL,
  `updated_by` int(11) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `totalPaid` decimal(12,2) DEFAULT 0.00,
  `remainingBalance` decimal(12,2) DEFAULT 0.00,
  `paid_installments` int(11) DEFAULT 0,
  `skipped_installments` int(11) DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `loans`
--

INSERT INTO `loans` (`id`, `employee_id`, `loanOptionId`, `loanID`, `loanAmount`, `installments`, `interestApplicable`, `interestRateType`, `interestRate`, `monthlyPayment`, `finalAmount`, `requestDate`, `applicableFrom`, `purpose`, `status`, `approved_at`, `approved_by`, `note`, `created_by`, `updated_by`, `created_at`, `updated_at`, `totalPaid`, `remainingBalance`, `paid_installments`, `skipped_installments`) VALUES
(1, 1, 1, '112', 34000, 10, 'no', 'null', 0.00, 3400.00, 34000.00, '2026-03-01', '2026-03-01', 'wedding', 'approved', '2026-03-09', 'Admin', '', NULL, NULL, '2026-03-09 06:28:19', '2026-04-08 10:12:21', 8800.00, 25200.00, 0, 0);

-- --------------------------------------------------------

--
-- Table structure for table `loan_options`
--

CREATE TABLE `loan_options` (
  `id` int(11) NOT NULL,
  `name` varchar(100) NOT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  `updated_at` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `created_by` int(11) DEFAULT NULL,
  `updated_by` int(11) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;

--
-- Dumping data for table `loan_options`
--

INSERT INTO `loan_options` (`id`, `name`, `created_at`, `updated_at`, `created_by`, `updated_by`) VALUES
(1, 'Personal', '2026-03-09 11:57:42', '2026-03-09 11:57:42', 1, 1);

-- --------------------------------------------------------

--
-- Table structure for table `loan_payments`
--

CREATE TABLE `loan_payments` (
  `id` int(11) NOT NULL,
  `loan_id` int(11) NOT NULL,
  `employee_id` int(11) NOT NULL,
  `payment_date` date DEFAULT NULL,
  `payment_amount` decimal(15,2) DEFAULT NULL,
  `reference_no` varchar(50) DEFAULT NULL,
  `remarks` text DEFAULT NULL,
  `month` varchar(20) NOT NULL,
  `status` varchar(20) DEFAULT NULL,
  `created_by` int(11) DEFAULT NULL,
  `updated_by` int(11) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `skipped_at` timestamp NULL DEFAULT NULL,
  `paid_at` timestamp NULL DEFAULT NULL,
  `payment_source` varchar(50) DEFAULT 'Salary'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `loan_payments`
--

INSERT INTO `loan_payments` (`id`, `loan_id`, `employee_id`, `payment_date`, `payment_amount`, `reference_no`, `remarks`, `month`, `status`, `created_by`, `updated_by`, `created_at`, `updated_at`, `skipped_at`, `paid_at`, `payment_source`) VALUES
(1, 1, 1, '2026-03-09', 4000.00, 'PAY-1773049703022', '', 'Mar 2026', 'paid', NULL, NULL, '2026-03-09 09:48:23', '2026-03-09 09:48:23', NULL, NULL, 'Salary'),
(2, 1, 1, '2026-03-09', 300.00, 'PAY-1773049786621', '', 'Apr 2026', 'paid', NULL, NULL, '2026-03-09 09:49:46', '2026-03-09 09:49:46', NULL, NULL, 'Salary'),
(3, 1, 1, '2026-04-08', 4000.00, 'PAY-1775643097322', '', 'Apr 2026', 'paid', NULL, NULL, '2026-04-08 10:11:37', '2026-04-08 10:11:37', NULL, NULL, 'Salary'),
(4, 1, 1, '2026-03-17', 500.00, 'PAY-1775643141449', '', 'May 2026', 'paid', NULL, NULL, '2026-04-08 10:12:21', '2026-04-08 10:12:21', NULL, NULL, 'Salary');

-- --------------------------------------------------------

--
-- Table structure for table `monthly_contributions`
--

CREATE TABLE `monthly_contributions` (
  `id` int(11) NOT NULL,
  `employee_id` varchar(50) DEFAULT NULL,
  `year` int(11) DEFAULT NULL,
  `month` int(11) DEFAULT NULL,
  `basic_salary` decimal(10,2) DEFAULT NULL,
  `worked_days` int(11) DEFAULT NULL,
  `late_amount` decimal(10,2) DEFAULT NULL,
  `contribution_base` decimal(10,2) DEFAULT NULL,
  `epf_employee` decimal(10,2) DEFAULT NULL,
  `epf_employer` decimal(10,2) DEFAULT NULL,
  `etf_employer` decimal(10,2) DEFAULT NULL,
  `net_payable` decimal(10,2) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `monthly_salaries`
--

CREATE TABLE `monthly_salaries` (
  `id` int(11) NOT NULL,
  `employee_id` int(11) DEFAULT NULL,
  `month` int(11) DEFAULT NULL,
  `year` int(11) DEFAULT NULL,
  `basic_salary` decimal(10,2) DEFAULT NULL,
  `salary_type` varchar(20) DEFAULT 'Monthly',
  `calculation_details` text DEFAULT NULL,
  `worked_days` int(11) DEFAULT 0,
  `total_days` int(11) DEFAULT 0,
  `shifts_worked` int(11) DEFAULT 0,
  `net_pay` decimal(10,2) DEFAULT NULL,
  `total_deductions` decimal(10,2) DEFAULT NULL,
  `total_allowances` decimal(10,2) DEFAULT NULL,
  `tax_amount` decimal(15,2) DEFAULT 0.00,
  `status` varchar(20) DEFAULT 'Pending',
  `allowances_details` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL,
  `deductions_details` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `month_year` date DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `monthly_salaries`
--

INSERT INTO `monthly_salaries` (`id`, `employee_id`, `month`, `year`, `basic_salary`, `salary_type`, `calculation_details`, `worked_days`, `total_days`, `shifts_worked`, `net_pay`, `total_deductions`, `total_allowances`, `tax_amount`, `status`, `allowances_details`, `deductions_details`, `created_at`, `month_year`) VALUES
(1, 1, 5, 2026, 1000.00, 'Shift', '1 shifts × ₹1000.00 = ₹1000.00', 1, 1, 1, 820.00, 580.00, 400.00, 0.00, 'Paid', '[{\"type\":\"meal\",\"amount\":400,\"description\":\"Rule-based: meal\",\"ruleId\":2}]', '[{\"type\":\"EPF Employee Contribution\",\"amount\":80,\"description\":\"EPF (8%) on Base Rs.1000.00\"},{\"type\":\"Personal Deduction\",\"amount\":500,\"description\":\"wedding - May 2026\",\"loanId\":1}]', '2026-04-28 05:45:27', '2026-05-01'),
(2, 20, 5, 2026, 12000.00, 'Daily', '8 days × ₹1500.00 = ₹12000.00', 5, 9, 5, 6337.49, 7262.51, 1600.00, 0.00, 'Pending', '[{\"type\":\"meal\",\"amount\":1600,\"description\":\"Rule-based: meal\",\"ruleId\":2}]', '[{\"type\":\"Stamp Duty\",\"amount\":5000,\"description\":\"Monthly meal deduction\"},{\"type\":\"EPF Employee Contribution\",\"amount\":600,\"description\":\"EPF (8%) on Base Rs.7500.00\"},{\"type\":\"Total Late Deduction\",\"amount\":162.51,\"description\":\"Total approved late deductions\"},{\"type\":\"Total Absent Deduction\",\"amount\":1500,\"description\":\"Total approved absent deductions\"}]', '2026-04-28 05:45:27', '2026-05-01'),
(3, 22, 5, 2026, 50000.00, 'Monthly', 'Monthly fixed: ₹50000.00', 20, 27, 20, 53115.54, 14694.46, 17810.00, 0.00, 'Pending', '[{\"type\":\"meal\",\"amount\":8600,\"description\":\"Rule-based: meal\",\"ruleId\":2},{\"type\":\"production\",\"amount\":6210,\"description\":\"Rule-based: production\",\"ruleId\":3},{\"type\":\"commision 1\",\"amount\":3000,\"description\":null}]', '[{\"type\":\"Salary Advance\",\"amount\":10000,\"description\":null},{\"type\":\"EPF Employee Contribution\",\"amount\":4000,\"description\":\"EPF (8%) on Base Rs.50000.00\"},{\"type\":\"Total Late Deduction\",\"amount\":694.46,\"description\":\"Total approved late deductions\"},{\"type\":\"Total Absent Deduction\",\"amount\":0,\"description\":\"Total approved absent deductions\"}]', '2026-04-28 05:45:27', '2026-05-01'),
(4, 23, 5, 2026, 145000.00, 'Hybrid', 'Base ₹25000.00 + (24 extra days × ₹5000.00) = ₹145000.00', 44, 29, 44, 136617.80, 23600.00, 15870.00, 652.20, 'Pending', '[{\"type\":\"meal\",\"amount\":9200,\"description\":\"Rule-based: meal\",\"ruleId\":2},{\"type\":\"production\",\"amount\":6670,\"description\":\"Rule-based: production\",\"ruleId\":3}]', '[{\"type\":\"Meal Deduction\",\"amount\":6000,\"description\":null},{\"type\":\"EPF Employee Contribution\",\"amount\":17600,\"description\":\"EPF (8%) on Base Rs.220000.00\"}]', '2026-04-28 05:45:27', '2026-05-01'),
(5, 24, 5, 2026, 16000.00, 'Shift', '8 shifts × ₹2000.00 = ₹16000.00', 6, 8, 8, 17544.17, 1055.83, 2600.00, 0.00, 'Pending', '[{\"type\":\"meal\",\"amount\":2600,\"description\":\"Rule-based: meal\",\"ruleId\":2}]', '[{\"type\":\"EPF Employee Contribution\",\"amount\":960,\"description\":\"EPF (8%) on Base Rs.12000.00\"},{\"type\":\"Total Late Deduction\",\"amount\":95.83,\"description\":\"Total approved late deductions\"}]', '2026-04-28 05:45:27', '2026-05-01'),
(6, 20, 5, 2026, 7500.00, 'Daily', '5 days × ₹1500.00 = ₹7500.00', 5, 9, 5, 1837.49, 7262.51, 1600.00, 0.00, 'Pending', '[{\"type\":\"meal\",\"amount\":1600,\"description\":\"Rule-based: meal\",\"ruleId\":2}]', '[{\"type\":\"Stamp Duty\",\"amount\":5000,\"description\":\"Monthly meal deduction\"},{\"type\":\"EPF Employee Contribution\",\"amount\":600,\"description\":\"EPF (8%) on Base Rs.7500.00\"},{\"type\":\"Total Late Deduction\",\"amount\":162.51,\"description\":\"Total approved late deductions\"},{\"type\":\"Total Absent Deduction\",\"amount\":1500,\"description\":\"Total approved absent deductions\"}]', '2026-04-28 06:09:34', '2026-05-01'),
(7, 23, 5, 2026, 220000.00, 'Hybrid', 'Base ₹25000.00 + (39 extra shifts × ₹5000.00) = ₹220000.00', 44, 29, 44, 206813.40, 23600.00, 15870.00, 5456.60, 'Paid', '[{\"type\":\"meal\",\"amount\":9200,\"description\":\"Rule-based: meal\",\"ruleId\":2},{\"type\":\"production\",\"amount\":6670,\"description\":\"Rule-based: production\",\"ruleId\":3}]', '[{\"type\":\"Meal Deduction\",\"amount\":6000,\"description\":null},{\"type\":\"EPF Employee Contribution\",\"amount\":17600,\"description\":\"EPF (8%) on Base Rs.220000.00\"}]', '2026-04-28 06:09:34', '2026-05-01'),
(8, 24, 5, 2026, 12000.00, 'Shift', '6 shifts × ₹2000.00 = ₹12000.00', 6, 8, 6, 13544.17, 1055.83, 2600.00, 0.00, 'Pending', '[{\"type\":\"meal\",\"amount\":2600,\"description\":\"Rule-based: meal\",\"ruleId\":2}]', '[{\"type\":\"EPF Employee Contribution\",\"amount\":960,\"description\":\"EPF (8%) on Base Rs.12000.00\"},{\"type\":\"Total Late Deduction\",\"amount\":95.83,\"description\":\"Total approved late deductions\"}]', '2026-04-28 06:09:34', '2026-05-01'),
(9, 20, 5, 2026, 7500.00, 'Daily', '5 days × ₹1500.00 = ₹7500.00', 5, 9, 5, 3500.00, 5600.00, 1600.00, 0.00, 'Pending', '[{\"type\":\"meal\",\"amount\":1600,\"description\":\"Rule-based: meal\",\"ruleId\":2}]', '[{\"type\":\"Stamp Duty\",\"amount\":5000,\"description\":\"Monthly meal deduction\"},{\"type\":\"EPF Employee Contribution\",\"amount\":600,\"description\":\"EPF (8%) on Base Rs.7500.00\"}]', '2026-04-28 06:25:01', '2026-05-01'),
(10, 22, 5, 2026, 50000.00, 'Monthly', 'Monthly fixed: ₹50000.00', 20, 27, 20, 53810.00, 14000.00, 17810.00, 0.00, 'Pending', '[{\"type\":\"meal\",\"amount\":8600,\"description\":\"Rule-based: meal\",\"ruleId\":2},{\"type\":\"production\",\"amount\":6210,\"description\":\"Rule-based: production\",\"ruleId\":3},{\"type\":\"commision 1\",\"amount\":3000,\"description\":null}]', '[{\"type\":\"Salary Advance\",\"amount\":10000,\"description\":null},{\"type\":\"EPF Employee Contribution\",\"amount\":4000,\"description\":\"EPF (8%) on Base Rs.50000.00\"}]', '2026-04-28 06:25:01', '2026-05-01'),
(11, 24, 5, 2026, 12000.00, 'Shift', '6 shifts × ₹2000.00 = ₹12000.00', 6, 8, 6, 13640.00, 960.00, 2600.00, 0.00, 'Pending', '[{\"type\":\"meal\",\"amount\":2600,\"description\":\"Rule-based: meal\",\"ruleId\":2}]', '[{\"type\":\"EPF Employee Contribution\",\"amount\":960,\"description\":\"EPF (8%) on Base Rs.12000.00\"}]', '2026-04-28 06:25:01', '2026-05-01'),
(12, 20, 5, 2026, 7500.00, 'Daily', '5 days × ₹1500.00 = ₹7500.00', 5, 9, 5, 3337.49, 5762.51, 1600.00, 0.00, 'Pending', '[{\"type\":\"meal\",\"amount\":1600,\"description\":\"Rule-based: meal\",\"ruleId\":2}]', '[{\"type\":\"Stamp Duty\",\"amount\":5000,\"description\":\"Monthly meal deduction\"},{\"type\":\"EPF Employee Contribution\",\"amount\":600,\"description\":\"EPF (8%) on Base Rs.7500.00\"},{\"type\":\"Total Late Deduction\",\"amount\":162.51,\"description\":\"Total approved late deductions\"},{\"type\":\"Total Absent Deduction\",\"amount\":0,\"description\":\"Total approved absent deductions\"}]', '2026-04-28 06:46:23', '2026-05-01'),
(13, 22, 5, 2026, 50000.00, 'Monthly', 'Monthly fixed: ₹50000.00', 20, 27, 20, 49782.20, 18027.80, 17810.00, 0.00, 'Pending', '[{\"type\":\"meal\",\"amount\":8600,\"description\":\"Rule-based: meal\",\"ruleId\":2},{\"type\":\"production\",\"amount\":6210,\"description\":\"Rule-based: production\",\"ruleId\":3},{\"type\":\"commision 1\",\"amount\":3000,\"description\":null}]', '[{\"type\":\"Salary Advance\",\"amount\":10000,\"description\":null},{\"type\":\"EPF Employee Contribution\",\"amount\":4000,\"description\":\"EPF (8%) on Base Rs.50000.00\"},{\"type\":\"Total Late Deduction\",\"amount\":694.46,\"description\":\"Total approved late deductions\"},{\"type\":\"Total Absent Deduction\",\"amount\":3333.34,\"description\":\"Total approved absent deductions\"}]', '2026-04-28 06:46:23', '2026-05-01'),
(14, 24, 5, 2026, 12000.00, 'Shift', '6 shifts × ₹2000.00 = ₹12000.00', 6, 8, 6, 13544.17, 1055.83, 2600.00, 0.00, 'Pending', '[{\"type\":\"meal\",\"amount\":2600,\"description\":\"Rule-based: meal\",\"ruleId\":2}]', '[{\"type\":\"EPF Employee Contribution\",\"amount\":960,\"description\":\"EPF (8%) on Base Rs.12000.00\"},{\"type\":\"Total Late Deduction\",\"amount\":95.83,\"description\":\"Total approved late deductions\"}]', '2026-04-28 06:46:23', '2026-05-01'),
(15, 20, 5, 2026, 7500.00, 'Daily', '5 days × ₹1500.00 = ₹7500.00', 5, 9, 5, 21946.87, 5762.51, 20209.38, 0.00, 'Paid', '[{\"type\":\"meal\",\"amount\":1600,\"description\":\"Rule-based: meal\",\"ruleId\":2},{\"type\":\"Overtime\",\"amount\":18609.38,\"description\":\"normal: 15.50 hrs, Rs 4359.38; double: 38.00 hrs, Rs 14250.00\"}]', '[{\"type\":\"Stamp Duty\",\"amount\":5000,\"description\":\"Monthly meal deduction\"},{\"type\":\"EPF Employee Contribution\",\"amount\":600,\"description\":\"EPF (8%) on Base Rs.7500.00\"},{\"type\":\"Total Late Deduction\",\"amount\":162.51,\"description\":\"Total approved late deductions\"},{\"type\":\"Total Absent Deduction\",\"amount\":0,\"description\":\"Total approved absent deductions\"}]', '2026-04-28 06:58:12', '2026-05-01'),
(16, 22, 5, 2026, 50000.00, 'Monthly', 'Monthly fixed: ₹50000.00', 20, 27, 20, 91530.11, 17760.80, 59290.91, 0.00, 'Paid', '[{\"type\":\"meal\",\"amount\":8600,\"description\":\"Rule-based: meal\",\"ruleId\":2},{\"type\":\"production\",\"amount\":6210,\"description\":\"Rule-based: production\",\"ruleId\":3},{\"type\":\"Overtime\",\"amount\":41480.909999999996,\"description\":\"normal: 37.50 hrs, Rs 11723.96; double: 71.41 hrs, Rs 29756.95\"},{\"type\":\"commision 1\",\"amount\":3000,\"description\":null}]', '[{\"type\":\"Salary Advance\",\"amount\":10000,\"description\":null},{\"type\":\"EPF Employee Contribution\",\"amount\":3733,\"description\":\"EPF (8%) on Base Rs.46667.00\"},{\"type\":\"Total Late Deduction\",\"amount\":694.46,\"description\":\"Total approved late deductions\"},{\"type\":\"Total Absent Deduction\",\"amount\":3333.34,\"description\":\"Total approved absent deductions\"}]', '2026-04-28 06:58:12', '2026-05-01'),
(17, 24, 5, 2026, 12000.00, 'Shift', '6 shifts × ₹2000.00 = ₹12000.00', 6, 8, 6, 33344.17, 1055.83, 22400.00, 0.00, 'Paid', '[{\"type\":\"meal\",\"amount\":2600,\"description\":\"Rule-based: meal\",\"ruleId\":2},{\"type\":\"Overtime\",\"amount\":19800,\"description\":\"normal: 19.46 hrs, Rs 7300.00; double: 25.00 hrs, Rs 12500.00\"}]', '[{\"type\":\"EPF Employee Contribution\",\"amount\":960,\"description\":\"EPF (8%) on Base Rs.12000.00\"},{\"type\":\"Total Late Deduction\",\"amount\":95.83,\"description\":\"Total approved late deductions\"}]', '2026-04-28 06:58:12', '2026-05-01'),
(18, 23, 5, 2026, 88000.00, 'Shift', '44 shifts × ₹2000.00 = ₹88000.00', 44, 29, 44, 90830.00, 13040.00, 15870.00, 0.00, 'Paid', '[{\"type\":\"meal\",\"amount\":9200,\"description\":\"Rule-based: meal\",\"ruleId\":2},{\"type\":\"production\",\"amount\":6670,\"description\":\"Rule-based: production\",\"ruleId\":3}]', '[{\"type\":\"Meal Deduction\",\"amount\":6000,\"description\":null},{\"type\":\"EPF Employee Contribution\",\"amount\":7040,\"description\":\"EPF (8%) on Base Rs.88000.00\"}]', '2026-04-28 07:01:53', '2026-05-01'),
(19, 23, 5, 2026, 88000.00, 'Shift', '44 shifts × ₹2000.00 = ₹88000.00', 44, 29, 44, 163510.30, 13040.00, 90245.00, 1694.70, 'Paid', '[{\"type\":\"meal\",\"amount\":9200,\"description\":\"Rule-based: meal\",\"ruleId\":2},{\"type\":\"production\",\"amount\":6670,\"description\":\"Rule-based: production\",\"ruleId\":3},{\"type\":\"Overtime\",\"amount\":74375,\"description\":\"normal: 33.00 hrs, Rs 12375.00; double: 124.00 hrs, Rs 62000.00\"}]', '[{\"type\":\"Meal Deduction\",\"amount\":6000,\"description\":null},{\"type\":\"EPF Employee Contribution\",\"amount\":7040,\"description\":\"EPF (8%) on Base Rs.88000.00\"}]', '2026-04-28 08:09:29', '2026-05-01');

-- --------------------------------------------------------

--
-- Table structure for table `overtimesetting`
--

CREATE TABLE `overtimesetting` (
  `id` int(11) NOT NULL,
  `name` varchar(100) NOT NULL,
  `rate` decimal(5,2) NOT NULL,
  `is_fixed` tinyint(1) DEFAULT 0,
  `created_at` datetime DEFAULT current_timestamp(),
  `updated_at` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;

-- --------------------------------------------------------

--
-- Table structure for table `overtime_records`
--

CREATE TABLE `overtime_records` (
  `id` int(11) NOT NULL,
  `employee_id` int(11) NOT NULL,
  `shift_id` int(11) DEFAULT NULL,
  `date` date NOT NULL,
  `ot_hours` decimal(5,2) DEFAULT 0.00,
  `overtime_type` enum('normal','double','triple') DEFAULT 'normal',
  `amount` decimal(10,2) DEFAULT 0.00,
  `rate_per_hour` decimal(10,4) DEFAULT 0.0000,
  `status` enum('pending','approved','rejected') DEFAULT 'pending',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `created_by` int(11) DEFAULT NULL,
  `updated_by` int(11) DEFAULT NULL,
  `month_year` date DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;

--
-- Dumping data for table `overtime_records`
--

INSERT INTO `overtime_records` (`id`, `employee_id`, `shift_id`, `date`, `ot_hours`, `overtime_type`, `amount`, `rate_per_hour`, `status`, `created_at`, `updated_at`, `created_by`, `updated_by`, `month_year`) VALUES
(1, 22, 6, '2026-04-06', 0.73, 'normal', 229.17, 312.5000, 'approved', '2026-04-28 05:19:03', '2026-04-28 07:01:22', 1, 1, '2026-05-01'),
(2, 22, 6, '2026-04-07', 1.77, 'normal', 552.08, 312.5000, 'approved', '2026-04-28 05:19:03', '2026-04-28 07:01:22', 1, 1, '2026-05-01'),
(3, 22, 6, '2026-04-08', 1.77, 'normal', 552.08, 312.5000, 'approved', '2026-04-28 05:19:03', '2026-04-28 07:01:22', 1, 1, '2026-05-01'),
(4, 22, 6, '2026-04-09', 1.85, 'normal', 578.13, 312.5000, 'approved', '2026-04-28 05:19:03', '2026-04-28 07:01:22', 1, 1, '2026-05-01'),
(5, 22, 6, '2026-04-11', 5.97, 'normal', 1864.58, 312.5000, 'approved', '2026-04-28 05:19:03', '2026-04-28 07:01:22', 1, 1, '2026-05-01'),
(6, 22, 6, '2026-04-12', 11.00, 'double', 4583.33, 416.6667, 'approved', '2026-04-28 05:19:03', '2026-04-28 07:01:22', 1, 1, '2026-05-01'),
(7, 22, 6, '2026-04-13', 2.00, 'normal', 625.00, 312.5000, 'approved', '2026-04-28 05:19:03', '2026-04-28 07:01:22', 1, 1, '2026-05-01'),
(8, 22, 6, '2026-04-15', 1.98, 'normal', 619.79, 312.5000, 'approved', '2026-04-28 05:19:03', '2026-04-28 07:01:22', 1, 1, '2026-05-01'),
(9, 22, 6, '2026-04-16', 1.28, 'normal', 401.04, 312.5000, 'approved', '2026-04-28 05:19:03', '2026-04-28 07:01:22', 1, 1, '2026-05-01'),
(10, 22, 6, '2026-04-14', 9.00, 'double', 3750.00, 416.6667, 'approved', '2026-04-28 05:19:03', '2026-04-28 07:01:22', 1, 1, '2026-05-01'),
(11, 22, 6, '2026-04-18', 4.58, 'normal', 1432.29, 312.5000, 'approved', '2026-04-28 05:19:03', '2026-04-28 07:01:22', 1, 1, '2026-05-01'),
(12, 22, 6, '2026-04-19', 9.58, 'double', 3993.06, 416.6667, 'approved', '2026-04-28 05:19:03', '2026-04-28 07:01:22', 1, 1, '2026-05-01'),
(13, 22, 6, '2026-04-20', 3.53, 'normal', 1104.17, 312.5000, 'approved', '2026-04-28 05:19:03', '2026-04-28 07:01:22', 1, 1, '2026-05-01'),
(14, 22, 6, '2026-04-21', 3.58, 'normal', 1119.79, 312.5000, 'approved', '2026-04-28 05:19:03', '2026-04-28 07:01:22', 1, 1, '2026-05-01'),
(15, 22, 6, '2026-05-05', 0.73, 'normal', 229.17, 312.5000, 'approved', '2026-04-28 05:19:03', '2026-04-28 07:01:22', 1, 1, '2026-05-01'),
(16, 22, 6, '2026-05-04', 1.00, 'normal', 312.50, 312.5000, 'approved', '2026-04-28 05:19:03', '2026-04-28 07:01:22', 1, 1, '2026-05-01'),
(17, 22, 6, '2026-04-22', 0.78, 'normal', 244.79, 312.5000, 'approved', '2026-04-28 05:19:03', '2026-04-28 07:01:22', 1, 1, '2026-05-01'),
(18, 22, 6, '2026-04-23', 2.72, 'normal', 848.96, 312.5000, 'approved', '2026-04-28 05:19:03', '2026-04-28 07:01:22', 1, 1, '2026-05-01'),
(19, 22, 6, '2026-04-26', 10.00, 'double', 4166.67, 416.6667, 'approved', '2026-04-28 05:19:03', '2026-04-28 07:01:22', 1, 1, '2026-05-01'),
(20, 22, 6, '2026-04-27', 0.77, 'normal', 239.58, 312.5000, 'approved', '2026-04-28 05:19:03', '2026-04-28 07:01:22', 1, 1, '2026-05-01'),
(21, 22, 6, '2026-04-28', 0.80, 'normal', 250.00, 312.5000, 'approved', '2026-04-28 05:19:03', '2026-04-28 07:01:22', 1, 1, '2026-05-01'),
(22, 22, 6, '2026-04-29', 0.83, 'normal', 260.42, 312.5000, 'approved', '2026-04-28 05:19:03', '2026-04-28 07:01:22', 1, 1, '2026-05-01'),
(23, 22, 6, '2026-04-30', 0.83, 'normal', 260.42, 312.5000, 'approved', '2026-04-28 05:19:03', '2026-04-28 07:01:22', 1, 1, '2026-05-01'),
(24, 22, 6, '2026-05-01', 12.00, 'double', 5000.00, 416.6667, 'approved', '2026-04-28 05:19:03', '2026-04-28 07:01:22', 1, 1, '2026-05-01'),
(25, 22, 6, '2026-05-02', 10.00, 'double', 4166.67, 416.6667, 'approved', '2026-04-28 05:19:03', '2026-04-28 07:01:22', 1, 1, '2026-05-01'),
(26, 22, 6, '2026-05-03', 9.83, 'double', 4097.22, 416.6667, 'approved', '2026-04-28 05:19:03', '2026-04-28 07:01:22', 1, 1, '2026-05-01'),
(27, 24, 6, '2026-04-06', 0.58, 'normal', 218.75, 375.0000, 'approved', '2026-04-28 05:19:03', '2026-04-28 07:01:22', 1, 1, '2026-05-01'),
(28, 20, 5, '2026-04-12', 14.00, 'double', 5250.00, 375.0000, 'approved', '2026-04-28 05:19:03', '2026-04-28 07:01:22', 1, 1, '2026-05-01'),
(29, 20, 5, '2026-04-19', 12.00, 'double', 4500.00, 375.0000, 'approved', '2026-04-28 05:19:03', '2026-04-28 07:01:22', 1, 1, '2026-05-01'),
(30, 20, 5, '2026-04-25', 10.15, 'normal', 2854.69, 281.2500, 'approved', '2026-04-28 05:19:03', '2026-04-28 07:01:22', 1, 1, '2026-05-01'),
(31, 20, 5, '2026-04-26', 12.00, 'double', 4500.00, 375.0000, 'approved', '2026-04-28 05:19:03', '2026-04-28 07:01:22', 1, 1, '2026-05-01'),
(32, 24, 6, '2026-04-12', 15.00, 'double', 7500.00, 500.0000, 'approved', '2026-04-28 05:19:03', '2026-04-28 07:01:22', 1, 1, '2026-05-01'),
(33, 24, 6, '2026-04-07', 6.30, 'normal', 2362.50, 375.0000, 'approved', '2026-04-28 05:19:03', '2026-04-28 07:01:22', 1, 1, '2026-05-01'),
(34, 24, 6, '2026-04-08', 0.53, 'normal', 200.00, 375.0000, 'approved', '2026-04-28 05:19:03', '2026-04-28 07:01:22', 1, 1, '2026-05-01'),
(35, 20, 5, '2026-04-13', 2.60, 'normal', 731.25, 281.2500, 'approved', '2026-04-28 05:19:03', '2026-04-28 07:01:22', 1, 1, '2026-05-01'),
(36, 24, 6, '2026-04-11', 7.33, 'normal', 2750.00, 375.0000, 'approved', '2026-04-28 05:19:03', '2026-04-28 07:01:22', 1, 1, '2026-05-01'),
(37, 24, 6, '2026-04-14', 10.00, 'double', 5000.00, 500.0000, 'approved', '2026-04-28 05:19:03', '2026-04-28 07:01:22', 1, 1, '2026-05-01'),
(38, 20, 5, '2026-04-06', 2.75, 'normal', 773.44, 281.2500, 'approved', '2026-04-28 05:19:03', '2026-04-28 07:01:22', 1, 1, '2026-05-01'),
(39, 24, 6, '2026-04-13', 2.35, 'normal', 881.25, 375.0000, 'approved', '2026-04-28 05:19:03', '2026-04-28 07:01:22', 1, 1, '2026-05-01'),
(40, 24, 6, '2026-04-10', 2.37, 'normal', 887.50, 375.0000, 'approved', '2026-04-28 05:19:03', '2026-04-28 07:01:22', 1, 1, '2026-05-01'),
(227, 23, 6, '2026-04-11', 4.00, 'normal', 1500.00, 375.0000, 'approved', '2026-04-28 07:01:22', '2026-04-28 07:03:42', 1, 1, '2026-05-01'),
(228, 23, 6, '2026-04-12', 9.00, 'double', 4500.00, 500.0000, 'approved', '2026-04-28 07:01:22', '2026-04-28 07:03:42', 1, 1, '2026-05-01'),
(229, 23, 6, '2026-04-14', 9.00, 'double', 4500.00, 500.0000, 'approved', '2026-04-28 07:01:22', '2026-04-28 07:03:42', 1, 1, '2026-05-01'),
(230, 23, 6, '2026-04-18', 4.00, 'normal', 1500.00, 375.0000, 'approved', '2026-04-28 07:01:22', '2026-04-28 07:03:42', 1, 1, '2026-05-01'),
(231, 23, 6, '2026-04-19', 9.00, 'double', 4500.00, 500.0000, 'approved', '2026-04-28 07:01:22', '2026-04-28 07:03:42', 1, 1, '2026-05-01'),
(232, 23, 6, '2026-04-25', 4.00, 'normal', 1500.00, 375.0000, 'approved', '2026-04-28 07:01:22', '2026-04-28 07:03:42', 1, 1, '2026-05-01'),
(233, 23, 6, '2026-04-26', 9.00, 'double', 4500.00, 500.0000, 'approved', '2026-04-28 07:01:22', '2026-04-28 07:03:42', 1, 1, '2026-05-01'),
(234, 23, 6, '2026-05-02', 9.00, 'double', 4500.00, 500.0000, 'approved', '2026-04-28 07:01:22', '2026-04-28 07:03:42', 1, 1, '2026-05-01'),
(235, 23, 6, '2026-05-03', 9.00, 'double', 4500.00, 500.0000, 'approved', '2026-04-28 07:01:22', '2026-04-28 07:03:42', 1, 1, '2026-05-01'),
(236, 23, 4, '2026-04-11', 7.00, 'normal', 2625.00, 375.0000, 'approved', '2026-04-28 07:01:22', '2026-04-28 07:03:42', 1, 1, '2026-05-01'),
(237, 23, 4, '2026-04-12', 7.00, 'double', 3500.00, 500.0000, 'approved', '2026-04-28 07:01:22', '2026-04-28 07:03:42', 1, 1, '2026-05-01'),
(238, 23, 4, '2026-04-14', 7.00, 'double', 3500.00, 500.0000, 'approved', '2026-04-28 07:01:22', '2026-04-28 07:03:42', 1, 1, '2026-05-01'),
(239, 23, 4, '2026-04-18', 7.00, 'normal', 2625.00, 375.0000, 'approved', '2026-04-28 07:01:22', '2026-04-28 07:03:42', 1, 1, '2026-05-01'),
(240, 23, 4, '2026-04-19', 7.00, 'double', 3500.00, 500.0000, 'approved', '2026-04-28 07:01:22', '2026-04-28 07:03:42', 1, 1, '2026-05-01'),
(241, 23, 4, '2026-04-25', 7.00, 'normal', 2625.00, 375.0000, 'approved', '2026-04-28 07:01:22', '2026-04-28 07:03:42', 1, 1, '2026-05-01'),
(242, 23, 4, '2026-04-26', 7.00, 'double', 3500.00, 500.0000, 'approved', '2026-04-28 07:01:22', '2026-04-28 07:03:42', 1, 1, '2026-05-01'),
(243, 23, 4, '2026-05-03', 7.00, 'double', 3500.00, 500.0000, 'approved', '2026-04-28 07:01:22', '2026-04-28 07:03:42', 1, 1, '2026-05-01'),
(244, 23, 6, '2026-05-01', 10.00, 'double', 5000.00, 500.0000, 'approved', '2026-04-28 07:01:22', '2026-04-28 07:03:42', 1, 1, '2026-05-01'),
(245, 23, 4, '2026-05-01', 11.00, 'double', 5500.00, 500.0000, 'approved', '2026-04-28 07:01:22', '2026-04-28 07:03:42', 1, 1, '2026-05-01'),
(257, 23, 4, '2026-05-02', 14.00, 'double', 7000.00, 500.0000, 'approved', '2026-04-28 07:01:22', '2026-04-28 07:03:42', 1, 1, '2026-05-01');

-- --------------------------------------------------------

--
-- Table structure for table `overtime_settings`
--

CREATE TABLE `overtime_settings` (
  `id` int(11) NOT NULL,
  `department_id` int(11) NOT NULL,
  `overtime_type` enum('Normal','Double','Triple') NOT NULL,
  `day_type` enum('normal','sunday','holiday') DEFAULT 'normal',
  `holiday_type_id` int(11) DEFAULT NULL,
  `calculation_type` enum('fixed','rate') DEFAULT 'fixed',
  `rate` decimal(10,2) DEFAULT 0.00,
  `amount_per_hour` decimal(10,2) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `created_by` int(11) DEFAULT NULL,
  `updated_by` int(11) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;

--
-- Dumping data for table `overtime_settings`
--

INSERT INTO `overtime_settings` (`id`, `department_id`, `overtime_type`, `day_type`, `holiday_type_id`, `calculation_type`, `rate`, `amount_per_hour`, `created_at`, `updated_at`, `created_by`, `updated_by`) VALUES
(17, 7, 'Double', 'sunday', NULL, 'rate', 2.00, 2.00, '2026-04-09 08:59:57', '2026-04-09 09:00:18', 1, 1),
(18, 8, 'Double', 'sunday', NULL, 'rate', 2.00, 0.00, '2026-04-09 09:00:41', '2026-04-09 09:00:51', 1, 1),
(19, 6, 'Double', 'sunday', NULL, 'rate', 2.00, 0.00, '2026-04-09 09:01:06', '2026-04-09 09:01:06', 1, 1),
(20, 6, 'Double', 'holiday', 2, 'rate', 2.00, 0.00, '2026-04-21 05:33:42', '2026-04-21 05:33:42', 1, 1),
(21, 7, 'Double', 'holiday', 2, 'rate', 2.00, 0.00, '2026-04-21 05:45:22', '2026-04-21 05:45:22', 1, 1),
(22, 6, 'Normal', 'normal', NULL, 'rate', 1.50, 0.00, '2026-04-21 06:29:04', '2026-04-21 06:29:04', 1, 1),
(23, 7, 'Normal', 'normal', NULL, 'rate', 1.50, 0.00, '2026-04-21 06:29:27', '2026-04-21 06:29:27', 1, 1),
(24, 8, 'Normal', 'normal', NULL, 'rate', 1.50, 0.00, '2026-04-21 09:09:28', '2026-04-21 09:09:28', 1, 1),
(25, 8, 'Double', 'holiday', 2, 'rate', 2.00, 0.00, '2026-04-21 09:10:50', '2026-04-21 09:10:50', 1, 1);

-- --------------------------------------------------------

--
-- Table structure for table `payment_methods`
--

CREATE TABLE `payment_methods` (
  `id` int(11) NOT NULL,
  `method_name` varchar(100) NOT NULL,
  `description` text DEFAULT NULL,
  `created_by` int(11) DEFAULT NULL,
  `updated_by` int(11) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;

--
-- Dumping data for table `payment_methods`
--

INSERT INTO `payment_methods` (`id`, `method_name`, `description`, `created_by`, `updated_by`, `created_at`, `updated_at`) VALUES
(1, 'cash', '', 1, 1, '2026-02-25 10:34:01', '2026-02-25 10:34:01'),
(2, 'Bank', '', 1, 1, '2026-02-25 10:34:05', '2026-04-09 06:43:52');

-- --------------------------------------------------------

--
-- Table structure for table `payroll_lock`
--

CREATE TABLE `payroll_lock` (
  `id` int(11) NOT NULL,
  `month_year` date NOT NULL,
  `is_locked` tinyint(1) NOT NULL DEFAULT 0,
  `locked_by` int(11) DEFAULT NULL,
  `locked_at` datetime DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  `updated_at` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;

-- --------------------------------------------------------

--
-- Table structure for table `payroll_lock_audit`
--

CREATE TABLE `payroll_lock_audit` (
  `id` int(11) NOT NULL,
  `month_year` date NOT NULL,
  `action` enum('LOCK','UNLOCK','ADMIN_EDIT_AFTER_LOCK') NOT NULL,
  `details` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL,
  `performed_by` int(11) DEFAULT NULL,
  `performed_at` datetime DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `permissions`
--

CREATE TABLE `permissions` (
  `id` int(11) NOT NULL,
  `name` varchar(100) NOT NULL,
  `label` varchar(100) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;

--
-- Dumping data for table `permissions`
--

INSERT INTO `permissions` (`id`, `name`, `label`, `created_at`, `updated_at`) VALUES
(1, 'view_dashboard', 'View Dashboard', '2025-07-30 06:46:40', '2025-07-30 06:46:40'),
(2, 'view_employees', 'View Employees', '2025-07-30 06:46:40', '2025-07-30 06:46:40'),
(3, 'create_employee', 'Create Employee', '2025-07-30 06:46:40', '2025-07-30 06:46:40'),
(4, 'manage_branches', 'Manage Branches', '2025-07-30 06:46:40', '2025-07-30 06:46:40'),
(5, 'manage_settings', 'Manage System Settings', '2025-07-30 06:46:40', '2025-07-30 06:46:40'),
(6, 'manage_department', 'Manage Department', '2025-07-30 09:21:39', '2025-07-30 09:21:39'),
(7, 'manage_designation', 'Manage Designation', '2025-07-30 09:21:39', '2025-07-30 09:21:39'),
(8, 'manage_employeetype', 'Manage EmployeeType', '2025-07-30 09:21:39', '2025-07-30 09:21:39'),
(9, 'manage_allowanceoption', 'Manage Allowance Option ', '2025-07-30 09:21:39', '2025-07-30 09:21:39'),
(10, 'manage_deductionoptions', 'Manage Deduction Option', '2025-07-30 09:21:39', '2025-07-30 09:21:39'),
(11, 'manage_loanoption', 'Manage Loan Option', '2025-07-30 09:21:39', '2025-07-30 09:21:39'),
(12, 'manage_overtimesetting', 'Manage Overtime Setting', '2025-07-30 09:21:39', '2025-07-30 09:21:39'),
(13, 'manage_user', 'Manage User', '2025-08-01 04:10:13', '2025-08-01 04:10:13'),
(14, 'create_user', 'Create User', '2025-08-01 04:10:13', '2025-08-01 04:10:13'),
(15, 'edit_user', 'Edit User', '2025-08-01 04:10:13', '2025-08-01 04:10:13'),
(16, 'manage_leavetype', 'Manage LeaveType', '2025-08-02 07:04:09', '2025-08-02 07:04:09'),
(17, 'manage_attendance', 'Manage Attendance', '2025-08-05 04:23:00', '2025-08-05 04:23:00'),
(18, 'manage_leave', 'Manage Leave', '2025-08-12 09:31:44', '2025-08-12 09:31:44'),
(19, 'create_leave', 'Create Leave', '2025-08-12 09:31:44', '2025-08-12 09:31:44'),
(20, 'edit_leave', 'Edit Leave', '2025-08-12 09:31:44', '2025-08-12 09:31:44'),
(26, 'manage_basicsalary', 'Manage Basic Salary', '2025-08-14 04:37:00', '2025-08-14 04:37:00'),
(27, 'manage_allowance', 'Manage Allowance', '2025-08-14 04:37:00', '2025-08-14 04:37:00'),
(28, 'manage_commission', 'Manage Commission', '2025-08-14 04:37:00', '2025-08-14 04:37:00'),
(29, 'manage_loan', 'Manage Loan', '2025-08-14 04:37:00', '2025-08-14 04:37:00'),
(30, 'manage_overtime', 'Manage Overtime', '2025-08-14 04:37:00', '2025-08-14 04:37:00'),
(31, 'manage_deduction', 'Manage Deduction', '2025-08-14 04:37:00', '2025-08-14 04:37:00'),
(32, 'manage_advance', 'Manage Advance Payment', '2025-08-14 04:37:00', '2025-08-14 04:37:00'),
(33, 'manage_payroll', 'Manage Payroll', '2025-08-14 04:43:39', '2025-08-14 04:43:39'),
(34, 'create_loan', 'Create Loan', '2025-08-22 04:14:28', '2025-08-22 04:14:28'),
(35, 'manage_profile', 'Manage Profile', '2025-08-25 04:37:04', '2025-08-25 04:37:04'),
(36, 'manage_report', 'Manage Report', '2025-08-30 06:28:54', '2025-08-30 06:28:54'),
(37, 'manage_salary', 'Manage Salary', '2025-08-30 06:59:02', '2025-08-30 06:59:02'),
(38, 'manage_latededuction', 'Manage Latededuction', '2025-11-20 08:13:08', '2025-11-20 08:13:08'),
(39, 'manage_lateabsent', 'manage_lateabsent', '2025-11-20 08:15:14', '2025-11-20 08:15:14'),
(49, 'view_paysheet_report', 'View Paysheet Report', '2025-11-20 08:24:58', '2025-11-20 08:24:58'),
(50, 'view_employees_report', 'View Employees Report', '2025-11-20 08:24:58', '2025-11-20 08:24:58'),
(51, 'view_epf_report', 'View EPF Report', '2025-11-20 08:24:58', '2025-11-20 08:24:58'),
(52, 'view_etf_report', 'View ETF Report', '2025-11-20 08:24:58', '2025-11-20 08:24:58'),
(53, 'view_loan_report', 'View Loan Report', '2025-11-20 08:24:58', '2025-11-20 08:24:58'),
(54, 'view_loan_installments_report', 'View Loan Installments Report', '2025-11-20 08:24:58', '2025-11-20 08:24:58'),
(55, 'view_reports_dashboard', 'View Reports Dashboard', '2025-11-20 08:24:58', '2025-11-20 08:24:58'),
(56, 'view_salary_sheet_report', 'View Salary Sheet Report', '2025-11-20 08:24:58', '2025-11-20 08:24:58'),
(57, 'view_overtime_report', 'View Overtime Report', '2025-11-27 07:18:12', '2025-11-27 07:18:12'),
(58, 'view_leave_report', 'View Leave Report', '2025-11-27 08:12:25', '2025-11-27 08:12:25'),
(59, 'manage_advanceoptions', 'Manage Advance Options', '2026-01-13 05:37:14', '2026-01-13 05:37:14'),
(60, 'manage_employee_schedule', 'Manage Employee Schedule', '2026-02-16 05:31:06', '2026-02-16 05:31:06'),
(61, 'manage_paymentmethod', 'Manage Paymentmethod', '2026-02-25 10:32:08', '2026-02-25 10:32:08'),
(62, 'manage_holidaytype', 'manage_holidaytype', '2026-04-03 08:17:30', '2026-04-03 08:17:30');

-- --------------------------------------------------------

--
-- Table structure for table `public_holidays`
--

CREATE TABLE `public_holidays` (
  `id` int(11) NOT NULL,
  `date` date NOT NULL,
  `name` varchar(255) NOT NULL,
  `holiday_type_id` int(11) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;

--
-- Dumping data for table `public_holidays`
--

INSERT INTO `public_holidays` (`id`, `date`, `name`, `holiday_type_id`, `created_at`, `updated_at`) VALUES
(1, '2026-04-01', 'Poya', 1, '2026-04-03 09:31:37', '2026-04-03 09:31:37'),
(2, '2026-04-14', 'new year', 2, '2026-04-04 07:15:59', '2026-04-04 07:15:59'),
(3, '2026-05-01', 'vesak', 2, '2026-04-21 05:31:38', '2026-04-21 05:31:38'),
(4, '2026-05-02', 'next day vesak', 2, '2026-04-21 05:32:05', '2026-04-21 05:32:05');

-- --------------------------------------------------------

--
-- Table structure for table `role_permissions`
--

CREATE TABLE `role_permissions` (
  `id` int(11) NOT NULL,
  `role` varchar(50) NOT NULL,
  `permission_id` int(11) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;

--
-- Dumping data for table `role_permissions`
--

INSERT INTO `role_permissions` (`id`, `role`, `permission_id`, `created_at`, `updated_at`) VALUES
(1, 'admin', 3, '2025-07-30 06:47:32', '2025-07-30 06:47:32'),
(2, 'admin', 4, '2025-07-30 06:47:32', '2025-07-30 06:47:32'),
(3, 'admin', 5, '2025-07-30 06:47:32', '2025-07-30 06:47:32'),
(4, 'admin', 1, '2025-07-30 06:47:32', '2025-07-30 06:47:32'),
(5, 'admin', 2, '2025-07-30 06:47:32', '2025-07-30 06:47:32'),
(8, 'admin', 9, '2025-07-30 09:24:59', '2025-07-30 09:24:59'),
(9, 'admin', 10, '2025-07-30 09:24:59', '2025-07-30 09:24:59'),
(10, 'admin', 6, '2025-07-30 09:24:59', '2025-07-30 09:24:59'),
(11, 'admin', 7, '2025-07-30 09:24:59', '2025-07-30 09:24:59'),
(12, 'admin', 8, '2025-07-30 09:24:59', '2025-07-30 09:24:59'),
(13, 'admin', 11, '2025-07-30 09:24:59', '2025-07-30 09:24:59'),
(14, 'admin', 12, '2025-07-30 09:24:59', '2025-07-30 09:24:59'),
(15, 'admin', 14, '2025-08-01 04:10:52', '2025-08-01 04:10:52'),
(16, 'admin', 15, '2025-08-01 04:10:52', '2025-08-01 04:10:52'),
(17, 'admin', 13, '2025-08-01 04:10:52', '2025-08-01 04:10:52'),
(18, 'management', 1, '2025-08-01 06:01:54', '2025-08-01 06:01:54'),
(19, 'admin', 16, '2025-08-02 07:04:32', '2025-08-02 07:04:32'),
(20, 'admin', 17, '2025-08-05 04:23:33', '2025-08-05 04:23:33'),
(21, 'admin', 19, '2025-08-12 09:32:02', '2025-08-12 09:32:02'),
(22, 'admin', 20, '2025-08-12 09:32:02', '2025-08-12 09:32:02'),
(23, 'admin', 18, '2025-08-12 09:32:02', '2025-08-12 09:32:02'),
(24, 'admin', 32, '2025-08-14 04:37:22', '2025-08-14 04:37:22'),
(25, 'admin', 27, '2025-08-14 04:37:22', '2025-08-14 04:37:22'),
(26, 'admin', 26, '2025-08-14 04:37:22', '2025-08-14 04:37:22'),
(27, 'admin', 28, '2025-08-14 04:37:22', '2025-08-14 04:37:22'),
(28, 'admin', 31, '2025-08-14 04:37:22', '2025-08-14 04:37:22'),
(29, 'admin', 29, '2025-08-14 04:37:22', '2025-08-14 04:37:22'),
(30, 'admin', 30, '2025-08-14 04:37:22', '2025-08-14 04:37:22'),
(31, 'admin', 33, '2025-08-14 04:43:58', '2025-08-14 04:43:58'),
(32, 'admin', 34, '2025-08-22 04:14:53', '2025-08-22 04:14:53'),
(33, 'admin', 35, '2025-08-25 04:37:19', '2025-08-25 04:37:19'),
(34, 'admin', 36, '2025-08-30 06:29:08', '2025-08-30 06:29:08'),
(35, 'admin', 37, '2025-08-30 06:59:22', '2025-08-30 06:59:22'),
(36, 'Management', 28, '2025-09-30 11:19:56', '2025-09-30 11:19:56'),
(37, 'Management', 27, '2025-10-02 08:05:20', '2025-10-02 08:05:20'),
(38, 'Management', 17, '2025-10-02 08:05:20', '2025-10-02 08:05:20'),
(39, 'Management', 37, '2025-10-02 08:05:20', '2025-10-02 08:05:20'),
(40, 'Management', 30, '2025-10-02 08:05:20', '2025-10-02 08:05:20'),
(41, 'Management', 31, '2025-10-02 08:05:20', '2025-10-02 08:05:20'),
(42, 'Management', 32, '2025-10-02 08:05:20', '2025-10-02 08:05:20'),
(43, 'Management', 33, '2025-10-02 08:05:20', '2025-10-02 08:05:20'),
(44, 'Management', 18, '2025-10-03 04:40:18', '2025-10-03 04:40:18'),
(45, 'Management', 19, '2025-10-03 04:40:18', '2025-10-03 04:40:18'),
(46, 'Management', 20, '2025-10-03 04:40:18', '2025-10-03 04:40:18'),
(47, 'Management', 37, '2025-10-03 04:40:18', '2025-10-03 04:40:18'),
(48, 'Management', 36, '2025-10-03 04:41:07', '2025-10-03 04:41:07'),
(49, 'admin', 39, '2025-11-20 08:33:57', '2025-11-20 08:33:57'),
(50, 'admin', 38, '2025-11-20 08:33:57', '2025-11-20 08:33:57'),
(51, 'admin', 50, '2025-11-20 08:33:57', '2025-11-20 08:33:57'),
(52, 'admin', 51, '2025-11-20 08:33:57', '2025-11-20 08:33:57'),
(53, 'admin', 52, '2025-11-20 08:33:57', '2025-11-20 08:33:57'),
(54, 'admin', 54, '2025-11-20 08:33:57', '2025-11-20 08:33:57'),
(55, 'admin', 53, '2025-11-20 08:33:57', '2025-11-20 08:33:57'),
(56, 'admin', 49, '2025-11-20 08:33:57', '2025-11-20 08:33:57'),
(57, 'admin', 55, '2025-11-20 08:33:57', '2025-11-20 08:33:57'),
(58, 'admin', 56, '2025-11-20 08:33:57', '2025-11-20 08:33:57'),
(59, 'admin', 57, '2025-11-27 07:20:23', '2025-11-27 07:20:23'),
(60, 'admin', 58, '2025-11-27 08:14:16', '2025-11-27 08:14:16'),
(61, 'admin', 59, '2026-01-13 05:42:54', '2026-01-13 05:42:54'),
(62, 'superadmin', 3, '2026-02-02 08:28:20', '2026-02-02 08:28:20'),
(63, 'superadmin', 19, '2026-02-02 08:28:20', '2026-02-02 08:28:20'),
(64, 'superadmin', 34, '2026-02-02 08:28:20', '2026-02-02 08:28:20'),
(65, 'superadmin', 14, '2026-02-02 08:28:20', '2026-02-02 08:28:20'),
(66, 'superadmin', 20, '2026-02-02 08:28:20', '2026-02-02 08:28:20'),
(67, 'superadmin', 15, '2026-02-02 08:28:20', '2026-02-02 08:28:20'),
(68, 'superadmin', 32, '2026-02-02 08:28:20', '2026-02-02 08:28:20'),
(69, 'superadmin', 59, '2026-02-02 08:28:20', '2026-02-02 08:28:20'),
(70, 'superadmin', 27, '2026-02-02 08:28:20', '2026-02-02 08:28:20'),
(71, 'superadmin', 9, '2026-02-02 08:28:20', '2026-02-02 08:28:20'),
(72, 'superadmin', 17, '2026-02-02 08:28:20', '2026-02-02 08:28:20'),
(73, 'superadmin', 26, '2026-02-02 08:28:20', '2026-02-02 08:28:20'),
(74, 'superadmin', 4, '2026-02-02 08:28:20', '2026-02-02 08:28:20'),
(75, 'superadmin', 28, '2026-02-02 08:28:20', '2026-02-02 08:28:20'),
(76, 'superadmin', 31, '2026-02-02 08:28:20', '2026-02-02 08:28:20'),
(77, 'superadmin', 10, '2026-02-02 08:28:20', '2026-02-02 08:28:20'),
(78, 'superadmin', 6, '2026-02-02 08:28:20', '2026-02-02 08:28:20'),
(79, 'superadmin', 7, '2026-02-02 08:28:20', '2026-02-02 08:28:20'),
(80, 'superadmin', 8, '2026-02-02 08:28:20', '2026-02-02 08:28:20'),
(81, 'superadmin', 39, '2026-02-02 08:28:20', '2026-02-02 08:28:20'),
(82, 'superadmin', 38, '2026-02-02 08:28:20', '2026-02-02 08:28:20'),
(83, 'superadmin', 18, '2026-02-02 08:28:20', '2026-02-02 08:28:20'),
(84, 'superadmin', 16, '2026-02-02 08:28:20', '2026-02-02 08:28:20'),
(85, 'superadmin', 29, '2026-02-02 08:28:20', '2026-02-02 08:28:20'),
(86, 'superadmin', 11, '2026-02-02 08:28:20', '2026-02-02 08:28:20'),
(87, 'superadmin', 30, '2026-02-02 08:28:20', '2026-02-02 08:28:20'),
(88, 'superadmin', 12, '2026-02-02 08:28:20', '2026-02-02 08:28:20'),
(89, 'superadmin', 33, '2026-02-02 08:28:20', '2026-02-02 08:28:20'),
(90, 'superadmin', 35, '2026-02-02 08:28:20', '2026-02-02 08:28:20'),
(91, 'superadmin', 36, '2026-02-02 08:28:20', '2026-02-02 08:28:20'),
(92, 'superadmin', 37, '2026-02-02 08:28:20', '2026-02-02 08:28:20'),
(93, 'superadmin', 5, '2026-02-02 08:28:20', '2026-02-02 08:28:20'),
(94, 'superadmin', 13, '2026-02-02 08:28:20', '2026-02-02 08:28:20'),
(95, 'superadmin', 1, '2026-02-02 08:28:20', '2026-02-02 08:28:20'),
(96, 'superadmin', 2, '2026-02-02 08:28:20', '2026-02-02 08:28:20'),
(97, 'superadmin', 50, '2026-02-02 08:28:20', '2026-02-02 08:28:20'),
(98, 'superadmin', 51, '2026-02-02 08:28:20', '2026-02-02 08:28:20'),
(99, 'superadmin', 52, '2026-02-02 08:28:20', '2026-02-02 08:28:20'),
(100, 'superadmin', 58, '2026-02-02 08:28:20', '2026-02-02 08:28:20'),
(101, 'superadmin', 54, '2026-02-02 08:28:20', '2026-02-02 08:28:20'),
(102, 'superadmin', 53, '2026-02-02 08:28:20', '2026-02-02 08:28:20'),
(103, 'superadmin', 57, '2026-02-02 08:28:20', '2026-02-02 08:28:20'),
(104, 'superadmin', 49, '2026-02-02 08:28:20', '2026-02-02 08:28:20'),
(105, 'superadmin', 55, '2026-02-02 08:28:20', '2026-02-02 08:28:20'),
(106, 'superadmin', 56, '2026-02-02 08:28:20', '2026-02-02 08:28:20'),
(107, 'admin', 60, '2026-02-16 05:34:58', '2026-02-16 05:34:58'),
(108, 'admin', 61, '2026-02-25 10:32:48', '2026-02-25 10:32:48'),
(109, 'superadmin', 60, '2026-02-25 10:33:34', '2026-02-25 10:33:34'),
(110, 'superadmin', 61, '2026-02-25 10:33:34', '2026-02-25 10:33:34'),
(111, 'admin', 62, '2026-04-03 08:18:03', '2026-04-03 08:18:03'),
(112, 'superadmin', 62, '2026-04-03 08:19:06', '2026-04-03 08:19:06');

-- --------------------------------------------------------

--
-- Table structure for table `shifts`
--

CREATE TABLE `shifts` (
  `id` int(11) NOT NULL,
  `name` varchar(255) NOT NULL,
  `start_time` time NOT NULL,
  `end_time` time NOT NULL,
  `saturday_start_time` time DEFAULT NULL,
  `saturday_end_time` time DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;

--
-- Dumping data for table `shifts`
--

INSERT INTO `shifts` (`id`, `name`, `start_time`, `end_time`, `saturday_start_time`, `saturday_end_time`, `created_at`, `updated_at`) VALUES
(2, 'Day shift 1', '08:30:00', '17:00:00', '09:00:00', '13:00:00', '2026-02-11 07:06:15', '2026-02-11 07:06:15'),
(3, 'Day Shift 2 ', '07:30:00', '16:30:00', '09:00:00', '13:00:00', '2026-02-11 07:07:15', '2026-02-11 07:07:15'),
(4, 'Night Shift ', '19:00:00', '02:00:00', NULL, NULL, '2026-02-11 07:31:27', '2026-02-11 07:31:27'),
(5, 'GENARAL 7.00', '07:00:00', '19:00:00', '07:00:00', '12:00:00', '2026-04-09 09:19:42', '2026-04-09 09:19:42'),
(6, 'GENARAL 8.00', '08:00:00', '17:00:00', '08:00:00', '13:00:00', '2026-04-09 09:20:52', '2026-04-09 09:20:52');

-- --------------------------------------------------------

--
-- Table structure for table `users`
--

CREATE TABLE `users` (
  `id` int(11) NOT NULL,
  `name` varchar(100) NOT NULL,
  `email` varchar(100) NOT NULL,
  `password` varchar(100) NOT NULL,
  `role` varchar(50) NOT NULL,
  `status` tinyint(1) DEFAULT 1,
  `allow_multi_device_login` tinyint(1) NOT NULL DEFAULT 0,
  `image` varchar(150) DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  `updated_at` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `created_by` int(11) DEFAULT NULL,
  `updated_by` int(11) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `users`
--

INSERT INTO `users` (`id`, `name`, `email`, `password`, `role`, `status`, `image`, `created_at`, `updated_at`, `created_by`, `updated_by`) VALUES
(1, 'Admin', 'admin@example.com', '$2b$10$cJCCXKZ6c8pKAsbb3xWdrODwHSGykDDyoFemxXBTy7ge/1yUGlaPy', 'admin', 1, 'https://payrollstoragesvg.s3.ap-southeast-1.amazonaws.com/users/profile/1766050840495-35199313.jpg', '2025-08-01 11:18:22', '2026-04-09 12:20:21', NULL, NULL),
(5, 'SuperAdmin', 'superadmin@gmail.com', '$2b$10$HOMT.IZxDV4/t45XoRbCp.Bxeqaid.3UnqVLNSHnpMiQVpcoh3MVO', 'superadmin', 1, 'https://payrollstoragesvg.s3.ap-southeast-1.amazonaws.com/users/profile/1766050840495-35199313.jpg', '2026-02-02 13:29:53', '2026-02-02 14:02:24', NULL, NULL);

--
-- Indexes for dumped tables
--

--
-- Indexes for table `advance_option`
--
ALTER TABLE `advance_option`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_advance_option_name` (`name`),
  ADD KEY `idx_created_by` (`created_by`),
  ADD KEY `idx_updated_by` (`updated_by`);

--
-- Indexes for table `advance_payments`
--
ALTER TABLE `advance_payments`
  ADD PRIMARY KEY (`id`),
  ADD KEY `employee_id` (`employee_id`),
  ADD KEY `fk_advance_payments_created_by` (`created_by`),
  ADD KEY `fk_advance_payments_updated_by` (`updated_by`),
  ADD KEY `idx_month_year` (`month_year`);

--
-- Indexes for table `allowances`
--
ALTER TABLE `allowances`
  ADD PRIMARY KEY (`id`),
  ADD KEY `employee_id` (`employee_id`),
  ADD KEY `allowance_option_id` (`allowance_option_id`),
  ADD KEY `fk_allowances_created_by` (`created_by`),
  ADD KEY `fk_allowances_updated_by` (`updated_by`),
  ADD KEY `idx_month_year` (`month_year`);

--
-- Indexes for table `allowance_options`
--
ALTER TABLE `allowance_options`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `name` (`name`),
  ADD KEY `fk_allowance_options_created_by` (`created_by`),
  ADD KEY `fk_allowance_options_updated_by` (`updated_by`);

--
-- Indexes for table `allowance_rules`
--
ALTER TABLE `allowance_rules`
  ADD PRIMARY KEY (`id`),
  ADD KEY `employee_type_id` (`employee_type_id`),
  ADD KEY `created_by` (`created_by`),
  ADD KEY `updated_by` (`updated_by`);

--
-- Indexes for table `allowance_rule_employees`
--
ALTER TABLE `allowance_rule_employees`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `unique_rule_employee` (`rule_id`,`employee_id`),
  ADD KEY `employee_id` (`employee_id`);

--
-- Indexes for table `allowance_rule_employee_types`
--
ALTER TABLE `allowance_rule_employee_types`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `unique_rule_type` (`rule_id`,`employee_type_id`),
  ADD KEY `employee_type_id` (`employee_type_id`);

--
-- Indexes for table `allowance_rule_tiers`
--
ALTER TABLE `allowance_rule_tiers`
  ADD PRIMARY KEY (`id`),
  ADD KEY `rule_id` (`rule_id`);

--
-- Indexes for table `attendance`
--
ALTER TABLE `attendance`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `unique_attendance_multi` (`employee_id`,`date`,`shift_id`),
  ADD UNIQUE KEY `uniq_employee_date_shift_seq` (`employee_id`,`date`,`shift_id`,`shift_sequence`),
  ADD KEY `fk_attendance_created_by` (`created_by`),
  ADD KEY `fk_attendance_updated_by` (`updated_by`),
  ADD KEY `idx_month_year` (`month_year`),
  ADD KEY `fk_attendance_shift` (`shift_id`),
  ADD KEY `idx_employee_date` (`employee_id`,`date`),
  ADD KEY `idx_employee_shift` (`employee_id`,`shift_id`),
  ADD KEY `idx_date_shift` (`date`,`shift_id`);

--
-- Indexes for table `attendance_day_type_summary`
--
ALTER TABLE `attendance_day_type_summary`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_emp_month_year` (`employee_id`,`month`,`year`);

--
-- Indexes for table `attendance_raw_logs`
--
ALTER TABLE `attendance_raw_logs`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `unique_log` (`machine_id`,`card_id`,`log_time`),
  ADD KEY `employee_id` (`employee_id`);

--
-- Indexes for table `attendance_sessions`
--
ALTER TABLE `attendance_sessions`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `basic_salaries`
--
ALTER TABLE `basic_salaries`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `unique_active_salary` (`employee_id`,`effective_to`),
  ADD KEY `idx_employee_id` (`employee_id`),
  ADD KEY `idx_effective_from` (`effective_from`),
  ADD KEY `fk_basic_salaries_created_by` (`created_by`),
  ADD KEY `fk_basic_salaries_updated_by` (`updated_by`);

--
-- Indexes for table `branches`
--
ALTER TABLE `branches`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `name` (`name`),
  ADD KEY `fk_branches_created_by` (`created_by`),
  ADD KEY `fk_branches_updated_by` (`updated_by`);

--
-- Indexes for table `commissions`
--
ALTER TABLE `commissions`
  ADD PRIMARY KEY (`id`),
  ADD KEY `employee_id` (`employee_id`),
  ADD KEY `fk_commissions_created_by` (`created_by`),
  ADD KEY `fk_commissions_updated_by` (`updated_by`),
  ADD KEY `idx_month_year` (`month_year`);

--
-- Indexes for table `company_settings`
--
ALTER TABLE `company_settings`
  ADD PRIMARY KEY (`id`),
  ADD KEY `fk_company_created_by` (`created_by`),
  ADD KEY `fk_company_updated_by` (`updated_by`);

--
-- Indexes for table `deductions`
--
ALTER TABLE `deductions`
  ADD PRIMARY KEY (`id`),
  ADD KEY `employee_id` (`employee_id`),
  ADD KEY `deduction_option_id` (`deduction_option_id`),
  ADD KEY `fk_deductions_created_by` (`created_by`),
  ADD KEY `fk_deductions_updated_by` (`updated_by`),
  ADD KEY `idx_month_year` (`month_year`);

--
-- Indexes for table `deduction_options`
--
ALTER TABLE `deduction_options`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `name` (`name`),
  ADD KEY `fk_deduction_created_by` (`created_by`),
  ADD KEY `fk_deduction_updated_by` (`updated_by`);

--
-- Indexes for table `departments`
--
ALTER TABLE `departments`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `name` (`name`),
  ADD KEY `fk_departments_created_by` (`created_by`),
  ADD KEY `fk_departments_updated_by` (`updated_by`);

--
-- Indexes for table `designations`
--
ALTER TABLE `designations`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `name` (`name`),
  ADD KEY `fk_designations_created_by` (`created_by`),
  ADD KEY `fk_designations_updated_by` (`updated_by`);

--
-- Indexes for table `early_out_deductions`
--
ALTER TABLE `early_out_deductions`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_start_minutes` (`start_minutes`);

--
-- Indexes for table `early_out_records`
--
ALTER TABLE `early_out_records`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `unique_early_out_multi` (`employee_id`,`date`,`shift_id`),
  ADD KEY `idx_employee` (`employee_id`),
  ADD KEY `idx_date` (`date`),
  ADD KEY `idx_month_year` (`month_year`),
  ADD KEY `idx_status` (`status`);

--
-- Indexes for table `employees`
--
ALTER TABLE `employees`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `employeeId` (`employeeId`),
  ADD UNIQUE KEY `employeeId_2` (`employeeId`),
  ADD UNIQUE KEY `employeeId_3` (`employeeId`),
  ADD UNIQUE KEY `employeeId_4` (`employeeId`),
  ADD KEY `branchId` (`branchId`),
  ADD KEY `departmentId` (`departmentId`),
  ADD KEY `designationId` (`designationId`),
  ADD KEY `staffTypeId` (`staffTypeId`),
  ADD KEY `fk_employee_default_shift` (`default_shift_id`),
  ADD KEY `idx_employees_salary_type` (`salary_type`);

--
-- Indexes for table `employee_allowances`
--
ALTER TABLE `employee_allowances`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `unique_employee_rule_month` (`employee_id`,`rule_id`,`month`),
  ADD KEY `rule_id` (`rule_id`);

--
-- Indexes for table `employee_attendance_summaries`
--
ALTER TABLE `employee_attendance_summaries`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `unique_employee_period` (`employee_id`,`year`,`month`),
  ADD KEY `idx_summary_period` (`year`,`month`);

--
-- Indexes for table `employee_employee_types`
--
ALTER TABLE `employee_employee_types`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `unique_employee_type` (`employee_id`,`employee_type_id`),
  ADD KEY `employee_type_id` (`employee_type_id`);

--
-- Indexes for table `employee_overtimes`
--
ALTER TABLE `employee_overtimes`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_employee_overtime` (`employeeId`,`overtimeId`),
  ADD KEY `fk_overtime` (`overtimeId`);

--
-- Indexes for table `employee_schedules`
--
ALTER TABLE `employee_schedules`
  ADD PRIMARY KEY (`id`),
  ADD KEY `employee_id` (`employee_id`),
  ADD KEY `shift_id` (`shift_id`);

--
-- Indexes for table `employee_types`
--
ALTER TABLE `employee_types`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `name` (`name`),
  ADD KEY `fk_employee_types_created_by` (`created_by`),
  ADD KEY `fk_employee_types_updated_by` (`updated_by`);

--
-- Indexes for table `epf_etf_contributions`
--
ALTER TABLE `epf_etf_contributions`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `unique_contribution` (`employee_id`,`year`,`month`);

--
-- Indexes for table `fingerprint_machines`
--
ALTER TABLE `fingerprint_machines`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `holiday_types`
--
ALTER TABLE `holiday_types`
  ADD PRIMARY KEY (`id`),
  ADD KEY `fk_holiday_created_by` (`created_by`),
  ADD KEY `fk_holiday_updated_by` (`updated_by`);

--
-- Indexes for table `late_absent_records`
--
ALTER TABLE `late_absent_records`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `unique_late_absent_multi` (`employee_id`,`date`,`type`,`shift_id`),
  ADD KEY `idx_employee_date` (`employee_id`,`date`),
  ADD KEY `idx_status` (`status`);

--
-- Indexes for table `late_deductions`
--
ALTER TABLE `late_deductions`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `leaves`
--
ALTER TABLE `leaves`
  ADD PRIMARY KEY (`id`),
  ADD KEY `leave_type_id` (`leave_type_id`),
  ADD KEY `idx_month_year` (`month_year`);

--
-- Indexes for table `leave_types`
--
ALTER TABLE `leave_types`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `name` (`name`),
  ADD KEY `fk_leave_created_by` (`created_by`),
  ADD KEY `fk_leave_updated_by` (`updated_by`);

--
-- Indexes for table `leave_type_proration`
--
ALTER TABLE `leave_type_proration`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `unique_type_month` (`leave_type_id`,`eligible_from_month`);

--
-- Indexes for table `loans`
--
ALTER TABLE `loans`
  ADD PRIMARY KEY (`id`),
  ADD KEY `fk_loans_employee` (`employee_id`),
  ADD KEY `fk_loans_loanOption` (`loanOptionId`),
  ADD KEY `fk_loans_created_by` (`created_by`),
  ADD KEY `fk_loans_updated_by` (`updated_by`);

--
-- Indexes for table `loan_options`
--
ALTER TABLE `loan_options`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `name` (`name`),
  ADD KEY `fk_loan_created_by` (`created_by`),
  ADD KEY `fk_loan_updated_by` (`updated_by`);

--
-- Indexes for table `loan_payments`
--
ALTER TABLE `loan_payments`
  ADD PRIMARY KEY (`id`),
  ADD KEY `fk_loan_payments_loan` (`loan_id`),
  ADD KEY `fk_loan_payments_employee` (`employee_id`),
  ADD KEY `fk_loan_payments_created_by` (`created_by`),
  ADD KEY `fk_loan_payments_updated_by` (`updated_by`);

--
-- Indexes for table `monthly_contributions`
--
ALTER TABLE `monthly_contributions`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `unique_emp_month` (`employee_id`,`year`,`month`);

--
-- Indexes for table `monthly_salaries`
--
ALTER TABLE `monthly_salaries`
  ADD PRIMARY KEY (`id`),
  ADD KEY `employee_id` (`employee_id`),
  ADD KEY `idx_month_year` (`month_year`);

--
-- Indexes for table `overtimesetting`
--
ALTER TABLE `overtimesetting`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `overtime_records`
--
ALTER TABLE `overtime_records`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `unique_overtime_multi` (`employee_id`,`date`,`shift_id`),
  ADD KEY `fk_overtime_records_created_by` (`created_by`),
  ADD KEY `fk_overtime_records_updated_by` (`updated_by`),
  ADD KEY `idx_month_year` (`month_year`),
  ADD KEY `fk_overtime_shift` (`shift_id`);

--
-- Indexes for table `overtime_settings`
--
ALTER TABLE `overtime_settings`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `unique_dept_type` (`department_id`,`overtime_type`,`day_type`,`holiday_type_id`),
  ADD KEY `created_by` (`created_by`),
  ADD KEY `updated_by` (`updated_by`),
  ADD KEY `fk_ot_holiday_type` (`holiday_type_id`);

--
-- Indexes for table `payment_methods`
--
ALTER TABLE `payment_methods`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_payment_method_name` (`method_name`);

--
-- Indexes for table `payroll_lock`
--
ALTER TABLE `payroll_lock`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_month` (`month_year`),
  ADD KEY `fk_payroll_lock_user` (`locked_by`);

--
-- Indexes for table `payroll_lock_audit`
--
ALTER TABLE `payroll_lock_audit`
  ADD PRIMARY KEY (`id`),
  ADD KEY `fk_payroll_audit_user` (`performed_by`),
  ADD KEY `idx_payroll_lock_month` (`month_year`);

--
-- Indexes for table `permissions`
--
ALTER TABLE `permissions`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `name` (`name`);

--
-- Indexes for table `public_holidays`
--
ALTER TABLE `public_holidays`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `date` (`date`),
  ADD KEY `fk_public_holidays_holiday_type` (`holiday_type_id`);

--
-- Indexes for table `role_permissions`
--
ALTER TABLE `role_permissions`
  ADD PRIMARY KEY (`id`),
  ADD KEY `permission_id` (`permission_id`);

--
-- Indexes for table `shifts`
--
ALTER TABLE `shifts`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `users`
--
ALTER TABLE `users`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `email` (`email`),
  ADD UNIQUE KEY `password` (`password`),
  ADD KEY `created_by` (`created_by`),
  ADD KEY `updated_by` (`updated_by`);

--
-- AUTO_INCREMENT for dumped tables
--

--
-- AUTO_INCREMENT for table `advance_option`
--
ALTER TABLE `advance_option`
  MODIFY `id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `advance_payments`
--
ALTER TABLE `advance_payments`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `allowances`
--
ALTER TABLE `allowances`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `allowance_options`
--
ALTER TABLE `allowance_options`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `allowance_rules`
--
ALTER TABLE `allowance_rules`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=4;

--
-- AUTO_INCREMENT for table `allowance_rule_employees`
--
ALTER TABLE `allowance_rule_employees`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `allowance_rule_employee_types`
--
ALTER TABLE `allowance_rule_employee_types`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `allowance_rule_tiers`
--
ALTER TABLE `allowance_rule_tiers`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=6;

--
-- AUTO_INCREMENT for table `attendance`
--
ALTER TABLE `attendance`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=114;

--
-- AUTO_INCREMENT for table `attendance_day_type_summary`
--
ALTER TABLE `attendance_day_type_summary`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=10;

--
-- AUTO_INCREMENT for table `attendance_raw_logs`
--
ALTER TABLE `attendance_raw_logs`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=16;

--
-- AUTO_INCREMENT for table `attendance_sessions`
--
ALTER TABLE `attendance_sessions`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=7;

--
-- AUTO_INCREMENT for table `basic_salaries`
--
ALTER TABLE `basic_salaries`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=6;

--
-- AUTO_INCREMENT for table `branches`
--
ALTER TABLE `branches`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=5;

--
-- AUTO_INCREMENT for table `commissions`
--
ALTER TABLE `commissions`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=3;

--
-- AUTO_INCREMENT for table `deductions`
--
ALTER TABLE `deductions`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=4;

--
-- AUTO_INCREMENT for table `deduction_options`
--
ALTER TABLE `deduction_options`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=7;

--
-- AUTO_INCREMENT for table `departments`
--
ALTER TABLE `departments`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=10;

--
-- AUTO_INCREMENT for table `designations`
--
ALTER TABLE `designations`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=23;

--
-- AUTO_INCREMENT for table `early_out_deductions`
--
ALTER TABLE `early_out_deductions`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `early_out_records`
--
ALTER TABLE `early_out_records`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=4;

--
-- AUTO_INCREMENT for table `employees`
--
ALTER TABLE `employees`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=32;

--
-- AUTO_INCREMENT for table `employee_allowances`
--
ALTER TABLE `employee_allowances`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=762;

--
-- AUTO_INCREMENT for table `employee_attendance_summaries`
--
ALTER TABLE `employee_attendance_summaries`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=121;

--
-- AUTO_INCREMENT for table `employee_employee_types`
--
ALTER TABLE `employee_employee_types`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=65;

--
-- AUTO_INCREMENT for table `employee_overtimes`
--
ALTER TABLE `employee_overtimes`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=47;

--
-- AUTO_INCREMENT for table `employee_schedules`
--
ALTER TABLE `employee_schedules`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=14;

--
-- AUTO_INCREMENT for table `employee_types`
--
ALTER TABLE `employee_types`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=17;

--
-- AUTO_INCREMENT for table `epf_etf_contributions`
--
ALTER TABLE `epf_etf_contributions`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=542;

--
-- AUTO_INCREMENT for table `fingerprint_machines`
--
ALTER TABLE `fingerprint_machines`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT for table `holiday_types`
--
ALTER TABLE `holiday_types`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=8;

--
-- AUTO_INCREMENT for table `late_absent_records`
--
ALTER TABLE `late_absent_records`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=352;

--
-- AUTO_INCREMENT for table `late_deductions`
--
ALTER TABLE `late_deductions`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=6;

--
-- AUTO_INCREMENT for table `leaves`
--
ALTER TABLE `leaves`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=9;

--
-- AUTO_INCREMENT for table `leave_types`
--
ALTER TABLE `leave_types`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=5;

--
-- AUTO_INCREMENT for table `leave_type_proration`
--
ALTER TABLE `leave_type_proration`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=37;

--
-- AUTO_INCREMENT for table `loans`
--
ALTER TABLE `loans`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT for table `loan_options`
--
ALTER TABLE `loan_options`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT for table `loan_payments`
--
ALTER TABLE `loan_payments`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=5;

--
-- AUTO_INCREMENT for table `monthly_contributions`
--
ALTER TABLE `monthly_contributions`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `monthly_salaries`
--
ALTER TABLE `monthly_salaries`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=20;

--
-- AUTO_INCREMENT for table `overtimesetting`
--
ALTER TABLE `overtimesetting`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `overtime_records`
--
ALTER TABLE `overtime_records`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=261;

--
-- AUTO_INCREMENT for table `overtime_settings`
--
ALTER TABLE `overtime_settings`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=26;

--
-- AUTO_INCREMENT for table `payment_methods`
--
ALTER TABLE `payment_methods`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=3;

--
-- AUTO_INCREMENT for table `payroll_lock`
--
ALTER TABLE `payroll_lock`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `payroll_lock_audit`
--
ALTER TABLE `payroll_lock_audit`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `permissions`
--
ALTER TABLE `permissions`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=63;

--
-- AUTO_INCREMENT for table `public_holidays`
--
ALTER TABLE `public_holidays`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=5;

--
-- AUTO_INCREMENT for table `role_permissions`
--
ALTER TABLE `role_permissions`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=113;

--
-- AUTO_INCREMENT for table `shifts`
--
ALTER TABLE `shifts`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=7;

--
-- AUTO_INCREMENT for table `users`
--
ALTER TABLE `users`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=10;

--
-- Constraints for dumped tables
--

--
-- Constraints for table `advance_payments`
--
ALTER TABLE `advance_payments`
  ADD CONSTRAINT `advance_payments_ibfk_1` FOREIGN KEY (`employee_id`) REFERENCES `employees` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_advance_payments_created_by` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`),
  ADD CONSTRAINT `fk_advance_payments_updated_by` FOREIGN KEY (`updated_by`) REFERENCES `users` (`id`);

--
-- Constraints for table `allowances`
--
ALTER TABLE `allowances`
  ADD CONSTRAINT `allowances_ibfk_1` FOREIGN KEY (`employee_id`) REFERENCES `employees` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `allowances_ibfk_2` FOREIGN KEY (`allowance_option_id`) REFERENCES `allowance_options` (`id`),
  ADD CONSTRAINT `fk_allowances_created_by` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`),
  ADD CONSTRAINT `fk_allowances_updated_by` FOREIGN KEY (`updated_by`) REFERENCES `users` (`id`);

--
-- Constraints for table `allowance_options`
--
ALTER TABLE `allowance_options`
  ADD CONSTRAINT `fk_allowance_options_created_by` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`),
  ADD CONSTRAINT `fk_allowance_options_updated_by` FOREIGN KEY (`updated_by`) REFERENCES `users` (`id`);

--
-- Constraints for table `allowance_rules`
--
ALTER TABLE `allowance_rules`
  ADD CONSTRAINT `allowance_rules_ibfk_1` FOREIGN KEY (`employee_type_id`) REFERENCES `employee_types` (`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `allowance_rules_ibfk_2` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`),
  ADD CONSTRAINT `allowance_rules_ibfk_3` FOREIGN KEY (`updated_by`) REFERENCES `users` (`id`);

--
-- Constraints for table `allowance_rule_employees`
--
ALTER TABLE `allowance_rule_employees`
  ADD CONSTRAINT `allowance_rule_employees_ibfk_2` FOREIGN KEY (`employee_id`) REFERENCES `employees` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `allowance_rule_employee_types`
--
ALTER TABLE `allowance_rule_employee_types`
  ADD CONSTRAINT `allowance_rule_employee_types_ibfk_2` FOREIGN KEY (`employee_type_id`) REFERENCES `employee_types` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `allowance_rule_tiers`
--
ALTER TABLE `allowance_rule_tiers`
  ADD CONSTRAINT `allowance_rule_tiers_ibfk_1` FOREIGN KEY (`rule_id`) REFERENCES `allowance_rules` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `attendance`
--
ALTER TABLE `attendance`
  ADD CONSTRAINT `attendance_ibfk_1` FOREIGN KEY (`employee_id`) REFERENCES `employees` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_attendance_created_by` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`),
  ADD CONSTRAINT `fk_attendance_shift` FOREIGN KEY (`shift_id`) REFERENCES `shifts` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_attendance_updated_by` FOREIGN KEY (`updated_by`) REFERENCES `users` (`id`);

--
-- Constraints for table `attendance_day_type_summary`
--
ALTER TABLE `attendance_day_type_summary`
  ADD CONSTRAINT `attendance_day_type_summary_ibfk_1` FOREIGN KEY (`employee_id`) REFERENCES `employees` (`id`) ON DELETE CASCADE ON UPDATE CASCADE;

--
-- Constraints for table `attendance_raw_logs`
--
ALTER TABLE `attendance_raw_logs`
  ADD CONSTRAINT `attendance_raw_logs_ibfk_1` FOREIGN KEY (`employee_id`) REFERENCES `employees` (`id`) ON DELETE SET NULL;

--
-- Constraints for table `basic_salaries`
--
ALTER TABLE `basic_salaries`
  ADD CONSTRAINT `fk_basic_employee` FOREIGN KEY (`employee_id`) REFERENCES `employees` (`employeeId`) ON UPDATE CASCADE;

--
-- Constraints for table `branches`
--
ALTER TABLE `branches`
  ADD CONSTRAINT `fk_branches_created_by` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`),
  ADD CONSTRAINT `fk_branches_updated_by` FOREIGN KEY (`updated_by`) REFERENCES `users` (`id`);

--
-- Constraints for table `early_out_records`
--
ALTER TABLE `early_out_records`
  ADD CONSTRAINT `early_out_records_ibfk_1` FOREIGN KEY (`employee_id`) REFERENCES `employees` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `employees`
--
ALTER TABLE `employees`
  ADD CONSTRAINT `fk_employee_default_shift` FOREIGN KEY (`default_shift_id`) REFERENCES `shifts` (`id`);

--
-- Constraints for table `employee_allowances`
--
ALTER TABLE `employee_allowances`
  ADD CONSTRAINT `employee_allowances_ibfk_1` FOREIGN KEY (`employee_id`) REFERENCES `employees` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `employee_allowances_ibfk_2` FOREIGN KEY (`rule_id`) REFERENCES `allowance_rules` (`id`);

--
-- Constraints for table `employee_attendance_summaries`
--
ALTER TABLE `employee_attendance_summaries`
  ADD CONSTRAINT `employee_attendance_summaries_ibfk_1` FOREIGN KEY (`employee_id`) REFERENCES `employees` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `employee_employee_types`
--
ALTER TABLE `employee_employee_types`
  ADD CONSTRAINT `employee_employee_types_ibfk_1` FOREIGN KEY (`employee_id`) REFERENCES `employees` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `employee_employee_types_ibfk_2` FOREIGN KEY (`employee_type_id`) REFERENCES `employee_types` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `employee_schedules`
--
ALTER TABLE `employee_schedules`
  ADD CONSTRAINT `employee_schedules_ibfk_1` FOREIGN KEY (`employee_id`) REFERENCES `employees` (`id`),
  ADD CONSTRAINT `employee_schedules_ibfk_2` FOREIGN KEY (`shift_id`) REFERENCES `shifts` (`id`);

--
-- Constraints for table `holiday_types`
--
ALTER TABLE `holiday_types`
  ADD CONSTRAINT `fk_holiday_created_by` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `fk_holiday_updated_by` FOREIGN KEY (`updated_by`) REFERENCES `users` (`id`) ON DELETE SET NULL;

--
-- Constraints for table `leave_type_proration`
--
ALTER TABLE `leave_type_proration`
  ADD CONSTRAINT `leave_type_proration_ibfk_1` FOREIGN KEY (`leave_type_id`) REFERENCES `leave_types` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `overtime_records`
--
ALTER TABLE `overtime_records`
  ADD CONSTRAINT `fk_overtime_shift` FOREIGN KEY (`shift_id`) REFERENCES `shifts` (`id`) ON DELETE SET NULL;

--
-- Constraints for table `overtime_settings`
--
ALTER TABLE `overtime_settings`
  ADD CONSTRAINT `fk_ot_holiday_type` FOREIGN KEY (`holiday_type_id`) REFERENCES `holiday_types` (`id`);

--
-- Constraints for table `public_holidays`
--
ALTER TABLE `public_holidays`
  ADD CONSTRAINT `fk_public_holidays_holiday_type` FOREIGN KEY (`holiday_type_id`) REFERENCES `holiday_types` (`id`) ON DELETE SET NULL ON UPDATE CASCADE;
COMMIT;

/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
