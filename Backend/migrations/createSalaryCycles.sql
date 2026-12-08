CREATE TABLE IF NOT EXISTS salary_cycles (
  id INT NOT NULL AUTO_INCREMENT,
  name VARCHAR(100) NOT NULL,
  cycle_type ENUM('monthly','semi_monthly','custom') NOT NULL DEFAULT 'monthly',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  is_default TINYINT(1) NOT NULL DEFAULT 0,
  created_by INT NULL,
  updated_by INT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_salary_cycles_name (name),
  KEY idx_salary_cycles_active (is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Run this too when salary_cycles already exists from an earlier installation.
ALTER TABLE salary_cycles ADD COLUMN IF NOT EXISTS is_default TINYINT(1) NOT NULL DEFAULT 0 AFTER is_active;

CREATE TABLE IF NOT EXISTS salary_cycle_periods (
  id INT NOT NULL AUTO_INCREMENT,
  salary_cycle_id INT NOT NULL,
  period_order TINYINT UNSIGNED NOT NULL,
  start_day TINYINT UNSIGNED NOT NULL,
  end_day TINYINT UNSIGNED NULL,
  end_of_month TINYINT(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  UNIQUE KEY uq_cycle_period_order (salary_cycle_id, period_order),
  CONSTRAINT fk_salary_cycle_period_cycle FOREIGN KEY (salary_cycle_id)
    REFERENCES salary_cycles(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS employee_salary_cycle_assignments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  employee_id INT NOT NULL,
  salary_cycle_id INT NOT NULL,
  effective_from DATE NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_by INT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_employee_cycle_effective_date (employee_id, effective_from),
  KEY idx_salary_cycle_assignment_cycle (salary_cycle_id),
  CONSTRAINT fk_salary_cycle_assignment_cycle FOREIGN KEY (salary_cycle_id) REFERENCES salary_cycles(id),
  CONSTRAINT fk_salary_cycle_assignment_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
