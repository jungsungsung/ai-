CREATE TABLE IF NOT EXISTS trips (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    title VARCHAR(100) NOT NULL,

    location VARCHAR(100) NOT NULL,

    start_date DATE NOT NULL,

    end_date DATE NOT NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT valid_trip_dates
        CHECK (end_date >= start_date)
);


CREATE TABLE IF NOT EXISTS records (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    trip_id INTEGER NOT NULL,

    comment TEXT,

    image_path TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT records_trip_id_fkey
        FOREIGN KEY (trip_id)
        REFERENCES trips(id)
        ON DELETE CASCADE
);