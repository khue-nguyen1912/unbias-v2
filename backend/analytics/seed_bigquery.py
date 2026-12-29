import os
import random
import uuid
from datetime import datetime, timedelta, timezone
from google.cloud import bigquery

PROJECT_ID = os.getenv("GCP_PROJECT_ID")  
DATASET_ID = "unbias_analytics"

if not PROJECT_ID:
    raise RuntimeError(
        "Set GCP_PROJECT_ID first, e.g.: export GCP_PROJECT_ID='your-gcp-project-id'"
    )

client = bigquery.Client(project=PROJECT_ID)
DATASET_REF = f"{PROJECT_ID}.{DATASET_ID}"

ROLE_SALARIES = {
    "junior": 75000.0,
    "mid": 110000.0,
    "senior": 150000.0,
    "executive": 210000.0,
}

DEPARTMENTS = ["Engineering", "Product", "Sales", "Operations", "Finance"]
BIAS_CATEGORIES = [
    ("gender", "bossy", 7, 0.82),
    ("gender", "gets too emotional", 8, 0.79),
    ("implicit_personality", "needs more gravitas", 5, 0.68),
    ("communication_style", "quiet in large meetings", 3, 0.74),
    ("age", "set in their ways", 7, 0.61),
    ("parental_status", "less flexible after hours", 8, 0.76),
]


def ensure_dataset_and_tables():
    dataset = bigquery.Dataset(DATASET_REF)
    dataset.location = "US"
    client.create_dataset(dataset, exists_ok=True)
    print(f"Dataset ready: {DATASET_REF}")

    # 1. dim_users
    users_schema = [
        bigquery.SchemaField("user_id", "STRING", mode="REQUIRED"),
        bigquery.SchemaField("cohort_week", "DATE", mode="REQUIRED"),
        bigquery.SchemaField("department", "STRING", mode="REQUIRED"),
        bigquery.SchemaField("role_level", "STRING", mode="REQUIRED"),
        bigquery.SchemaField("signup_ts", "TIMESTAMP", mode="REQUIRED"),
    ]
    client.create_table(
        bigquery.Table(f"{DATASET_REF}.dim_users", schema=users_schema),
        exists_ok=True,
    )

    # 2. fact_analyses
    analyses_schema = [
        bigquery.SchemaField("analysis_id", "STRING", mode="REQUIRED"),
        bigquery.SchemaField("user_id", "STRING", mode="REQUIRED"),
        bigquery.SchemaField("created_ts", "TIMESTAMP", mode="REQUIRED"),
        bigquery.SchemaField("role_band", "STRING", mode="REQUIRED"),
        bigquery.SchemaField("department", "STRING", mode="REQUIRED"),
        bigquery.SchemaField("bias_count", "INT64", mode="REQUIRED"),
        bigquery.SchemaField("avg_severity", "FLOAT64", mode="REQUIRED"),
        bigquery.SchemaField("capped_penalty_pct", "FLOAT64", mode="REQUIRED"),
        bigquery.SchemaField("annual_wage_gap_at_risk", "FLOAT64", mode="REQUIRED"),
        bigquery.SchemaField("ten_year_cumulative_impact", "FLOAT64", mode="REQUIRED"),
    ]
    client.create_table(
        bigquery.Table(f"{DATASET_REF}.fact_analyses", schema=analyses_schema),
        exists_ok=True,
    )

    # 3. fact_rewrite_events
    events_schema = [
        bigquery.SchemaField("event_id", "STRING", mode="REQUIRED"),
        bigquery.SchemaField("analysis_id", "STRING", mode="REQUIRED"),
        bigquery.SchemaField("user_id", "STRING", mode="REQUIRED"),
        bigquery.SchemaField("event_ts", "TIMESTAMP", mode="REQUIRED"),
        bigquery.SchemaField("bias_category", "STRING", mode="REQUIRED"),
        bigquery.SchemaField("term", "STRING", mode="REQUIRED"),
        bigquery.SchemaField("severity", "INT64", mode="REQUIRED"),
        bigquery.SchemaField("status", "STRING", mode="REQUIRED"),  # accepted | edited | rejected
    ]
    client.create_table(
        bigquery.Table(f"{DATASET_REF}.fact_rewrite_events", schema=events_schema),
        exists_ok=True,
    )
    print("Tables ready: dim_users, fact_analyses, fact_rewrite_events")


def generate_synthetic_warehouse(num_users: int = 120, days_back: int = 42):
    random.seed(42)
    now = datetime.now(timezone.utc)
    start_window = now - timedelta(days=days_back)

    users_rows = []
    analyses_rows = []
    events_rows = []

    for i in range(num_users):
        user_id = f"usr_{i+1:04d}"
        signup_offset = random.randint(0, days_back - 3)
        signup_ts = start_window + timedelta(days=signup_offset, hours=random.randint(8, 18))
        cohort_week = (signup_ts - timedelta(days=signup_ts.weekday())).date().isoformat()
        department = random.choice(DEPARTMENTS)
        role_level = random.choices(
            ["junior", "mid", "senior", "executive"], weights=[0.25, 0.40, 0.25, 0.10]
        )[0]

        users_rows.append(
            {
                "user_id": user_id,
                "cohort_week": cohort_week,
                "department": department,
                "role_level": role_level,
                "signup_ts": signup_ts.isoformat(),
            }
        )

        # Simulate realistic return behavior: ~48% return in week 1, ~31% return in weeks 2-4
        active_days = [0]
        for day_offset in range(1, days_back - signup_offset + 1):
            prob = 0.22 if day_offset <= 7 else (0.10 if day_offset <= 21 else 0.05)
            if random.random() < prob:
                active_days.append(day_offset)

        for d in active_days:
            sessions_today = random.choices([1, 2, 3], weights=[0.65, 0.25, 0.10])[0]
            for _ in range(sessions_today):
                created_ts = signup_ts + timedelta(days=d, minutes=random.randint(5, 360))
                if created_ts > now:
                    continue

                analysis_id = str(uuid.uuid4())
                num_flags = random.choices([0, 1, 2, 3], weights=[0.25, 0.35, 0.28, 0.12])[0]
                chosen_biases = random.sample(BIAS_CATEGORIES, k=num_flags)

                base_salary = ROLE_SALARIES[role_level]
                if num_flags == 0:
                    avg_sev = 0.0
                    capped_pen = 0.0
                    annual_gap = 0.0
                    ten_yr_gap = 0.0
                else:
                    avg_sev = round(sum(b[2] for b in chosen_biases) / num_flags, 2)
                    raw_pen = sum(0.004 * (b[2] / 5.0) for b in chosen_biases)
                    capped_pen = round(min(raw_pen, 0.15), 4)
                    annual_gap = round(base_salary * capped_pen, 2)
                    ten_yr_gap = round(
                        sum(annual_gap * (1.03 ** t) for t in range(10)), 2
                    )

                analyses_rows.append(
                    {
                        "analysis_id": analysis_id,
                        "user_id": user_id,
                        "created_ts": created_ts.isoformat(),
                        "role_band": role_level,
                        "department": department,
                        "bias_count": num_flags,
                        "avg_severity": avg_sev,
                        "capped_penalty_pct": capped_pen,
                        "annual_wage_gap_at_risk": annual_gap,
                        "ten_year_cumulative_impact": ten_yr_gap,
                    }
                )

                for cat, term, sev, base_accept_prob in chosen_biases:
                    roll = random.random()
                    if roll < base_accept_prob:
                        status = "accepted"
                    elif roll < base_accept_prob + 0.12:
                        status = "edited"
                    else:
                        status = "rejected"

                    events_rows.append(
                        {
                            "event_id": str(uuid.uuid4()),
                            "analysis_id": analysis_id,
                            "user_id": user_id,
                            "event_ts": (created_ts + timedelta(seconds=random.randint(8, 90))).isoformat(),
                            "bias_category": cat,
                            "term": term,
                            "severity": sev,
                            "status": status,
                        }
                    )

    # Truncate & reload cleanly so re-running is idempotent
    for table_name, rows in [
        ("dim_users", users_rows),
        ("fact_analyses", analyses_rows),
        ("fact_rewrite_events", events_rows),
    ]:
        job_config = bigquery.LoadJobConfig(
            write_disposition=bigquery.WriteDisposition.WRITE_TRUNCATE
        )
        job = client.load_table_from_json(
            rows, f"{DATASET_REF}.{table_name}", job_config=job_config
        )
        job.result()
        print(f"Loaded {len(rows)} rows into {table_name}")


def create_analytics_views():
    # View 1: Weekly Cohort Retention & Return Rate
    retention_sql = f"""
    CREATE OR REPLACE VIEW `{DATASET_REF}.vw_cohort_retention` AS
    WITH user_activity AS (
      SELECT
        u.user_id,
        u.cohort_week,
        u.department,
        u.role_level,
        DATE_DIFF(DATE(a.created_ts), DATE(u.signup_ts), WEEK) AS weeks_since_signup
      FROM `{DATASET_REF}.dim_users` u
      JOIN `{DATASET_REF}.fact_analyses` a
        ON u.user_id = a.user_id
    ),
    cohort_sizes AS (
      SELECT cohort_week, COUNT(DISTINCT user_id) AS cohort_users
      FROM `{DATASET_REF}.dim_users`
      GROUP BY cohort_week
    )
    SELECT
      ua.cohort_week,
      cs.cohort_users,
      ua.weeks_since_signup,
      COUNT(DISTINCT ua.user_id) AS active_users,
      ROUND(COUNT(DISTINCT ua.user_id) / cs.cohort_users, 4) AS retention_rate
    FROM user_activity ua
    JOIN cohort_sizes cs USING (cohort_week)
    WHERE ua.weeks_since_signup BETWEEN 0 AND 6
    GROUP BY 1, 2, 3
    ORDER BY 1, 3;
    """

    # View 2: Suggestion Acceptance Rate & Compensation Risk Mitigated by Category & Department
    acceptance_sql = f"""
    CREATE OR REPLACE VIEW `{DATASET_REF}.vw_rewrite_acceptance_summary` AS
    SELECT
      DATE(e.event_ts) AS event_date,
      a.department,
      a.role_band,
      e.bias_category,
      e.severity,
      COUNT(*) AS total_suggestions,
      COUNTIF(e.status = 'accepted') AS accepted_count,
      COUNTIF(e.status = 'edited') AS edited_count,
      COUNTIF(e.status = 'rejected') AS rejected_count,
      ROUND(COUNTIF(e.status IN ('accepted', 'edited')) / COUNT(*), 4) AS adoption_rate,
      ROUND(COUNTIF(e.status = 'accepted') / COUNT(*), 4) AS strict_acceptance_rate,
      ROUND(SUM(CASE WHEN e.status IN ('accepted', 'edited') THEN a.annual_wage_gap_at_risk / NULLIF(a.bias_count, 0) ELSE 0 END), 2) AS estimated_annual_gap_mitigated
    FROM `{DATASET_REF}.fact_rewrite_events` e
    JOIN `{DATASET_REF}.fact_analyses` a
      ON e.analysis_id = a.analysis_id
    GROUP BY 1, 2, 3, 4, 5;
    """

    client.query(retention_sql).result()
    client.query(acceptance_sql).result()
    print("Views created: vw_cohort_retention, vw_rewrite_acceptance_summary")


if __name__ == "__main__":
    ensure_dataset_and_tables()
    generate_synthetic_warehouse()
    create_analytics_views()