CREATE TABLE IF NOT EXISTS caregiver(id BIGINT PRIMARY KEY, name VARCHAR(20), gender CHAR(1), age INT, career INT, region VARCHAR(20), night BOOLEAN, wage INT, rating DECIMAL(2,1), reviews INT, intro VARCHAR(200), verified BOOLEAN);
CREATE TABLE IF NOT EXISTS caregiver_skill(caregiver_id BIGINT, skill VARCHAR(20), PRIMARY KEY(caregiver_id, skill));
CREATE TABLE IF NOT EXISTS care_request(id BIGINT AUTO_INCREMENT PRIMARY KEY, guardian VARCHAR(20), patient VARCHAR(20), region VARCHAR(20), place VARCHAR(20), start_date DATE, end_date DATE, night BOOLEAN, gender CHAR(1), budget INT, skills VARCHAR(100), memo VARCHAR(300), status VARCHAR(10) DEFAULT 'OPEN', created TIMESTAMP DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS offer(id BIGINT AUTO_INCREMENT PRIMARY KEY, request_id BIGINT NOT NULL REFERENCES care_request, caregiver_id BIGINT NOT NULL REFERENCES caregiver, status VARCHAR(10) DEFAULT 'SENT', created TIMESTAMP DEFAULT CURRENT_TIMESTAMP, UNIQUE(request_id, caregiver_id));
-- 간병인의 하루에는 한 건만 들어갈 수 있다.
CREATE TABLE IF NOT EXISTS work_day(caregiver_id BIGINT, work_date DATE, request_id BIGINT, PRIMARY KEY(caregiver_id, work_date));
