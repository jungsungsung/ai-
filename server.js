const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const session = require("express-session");
const pgSession = require("connect-pg-simple")(session);
const pool = require("./db");
const bcrypt = require("bcrypt");

const uploadDir = process.env.RAILWAY_VOLUME_MOUNT_PATH ||
    path.join(__dirname, "..", "uploads");
fs.mkdirSync(uploadDir, {
    recursive: true
});


const upload = multer({ dest: uploadDir });



const app = express();
const PORT = process.env.PORT || 3000;

let trips = [];
let nextTripId = 0;
let nextRecordId = 0;


app.set("trust proxy", 1);

app.use(express.json());

app.use(
    session({
        store: new pgSession({
            pool: pool,
            createTableIfMissing: true
        }),

        secret: process.env.SESSION_SECRET,

        resave: false,

        saveUninitialized: false,

        cookie: {
            httpOnly: true,
            secure: "auto",
            sameSite: "lax",
            maxAge: 1000 * 60 * 60 * 24 * 7
        }
    })
);
// app.use(express.urlencoded);
// app.use(express.static("front"));
app.use(
    express.static(path.join(__dirname, "front"))
);
app.use("/uploads", express.static(uploadDir));

//여행 기록 삭제 보조 함수


// 파일이 존재하면 삭제하는 함수
async function deleteFileIfExists(
    filePath,
    errorMessage
) {
    if (!filePath) {
        return;
    }

    try {
        await fs.promises.unlink(filePath);
    } catch (fileError) {
        // 이미 파일이 없다면 문제없는 것으로 처리
        if (fileError.code !== "ENOENT") {
            console.error(
                errorMessage,
                fileError
            );
        }
    }
}

// 로그인 API
app.post("/api/auth/login", async (req, res) => {
    try {
        // 1. 프론트에서 보낸 아이디와 비밀번호 꺼내기
        const { username, password } = req.body;


        // 2. 아이디나 비밀번호를 안 보냈으면 잘못된 요청
        if (!username || !password) {
            return res.status(400).json({
                message: "아이디와 비밀번호를 모두 입력해주세요."
            });
        }


        // 3. DB에서 해당 username을 가진 사용자 찾기
        const result = await pool.query(
            `
                SELECT
                    id,
                    username,   
                    password_hash
                FROM users
                WHERE username = $1
            `,
            [username]
        );


        // 4. 그런 사용자가 없으면 로그인 실패
        if (result.rows.length === 0) {
            return res.status(401).json({
                message: "아이디 또는 비밀번호가 올바르지 않습니다."
            });
        }


        const user = result.rows[0];


        // 5. 입력한 비밀번호와 DB의 암호화된 비밀번호 비교
        const isPasswordCorrect = await bcrypt.compare(
            password,
            user.password_hash
        );


        // 6. 비밀번호가 다르면 로그인 실패
        if (!isPasswordCorrect) {
            return res.status(401).json({
                message: "아이디 또는 비밀번호가 올바르지 않습니다."
            });
        }


        // 7. 로그인 성공
        // 세션 안에 이 사용자의 id를 저장
        req.session.userId = user.id;


        // 8. 성공 응답
        return res.status(200).json({
            message: "로그인 성공",
            username: user.username
        });

    } catch (error) {
        console.error("로그인 오류:", error);

        return res.status(500).json({
            message: "서버 오류가 발생했습니다."
        });
    }
});

//로그아웃 API
app.post("/api/auth/logout", (req, res) => {
    req.session.destroy((error) => {
        if (error) {
            console.error("로그아웃 오류:", error);

            return res.status(500).json({
                message: "로그아웃 중 오류가 발생했습니다."
            });
        }

        res.clearCookie("connect.sid");

        return res.status(200).json({
            message: "로그아웃 성공"
        });
    });
});

// 회원가입 API
app.post("/api/auth/signup", async (req, res) => {
    try {
        const { username, password } = req.body;

        // username과 password가 문자열인지 확인
        if (
            typeof username !== "string" ||
            typeof password !== "string"
        ) {
            return res.status(400).json({
                message: "사용자명과 비밀번호를 입력해주세요."
            });
        }

        // 사용자명 앞뒤 공백 제거
        const trimmedUsername = username.trim();

        if (trimmedUsername.length === 0) {
            return res.status(400).json({
                message: "사용자명을 입력해주세요."
            });
        }

        if (trimmedUsername.length > 50) {
            return res.status(400).json({
                message: "사용자명은 50자 이하여야 합니다."
            });
        }

        if (password.length < 8) {
            return res.status(400).json({
                message: "비밀번호는 8자 이상이어야 합니다."
            });
        }

        // 비밀번호 원문을 해시값으로 변환
        const passwordHash = await bcrypt.hash(password, 12);

        // users 테이블에 사용자 저장
        const result = await pool.query(
            `
                INSERT INTO users (
                    username,
                    password_hash
                )
                VALUES ($1, $2)
                RETURNING
                    id,
                    username,
                    created_at AS "createdAt"
            `,
            [trimmedUsername, passwordHash]
        );

        return res.status(201).json({
            message: "회원가입이 완료되었습니다.",
            user: result.rows[0]
        });
    } catch (error) {
        // username의 UNIQUE 조건을 위반한 경우
        if (error.code === "23505") {
            return res.status(409).json({
                message: "이미 사용 중인 사용자명입니다."
            });
        }

        console.error("회원가입 실패:", error);

        return res.status(500).json({
            message: "회원가입에 실패했습니다."
        });
    }
});

//여행 관련 api

/////////////////////////////////////////////////////////
// 여행 기록 조회
app.get("/api/trips", async (req, res) => {
    try {
        const userId = req.session.userId;
        const result = await pool.query(`
        
            
        SELECT
            id,
            title,
            location,
            start_date AS "startDate",
            end_date AS "endDate",
            created_at AS "createdAt",
            end_date - start_date AS duration
        
        FROM trips
        WHERE user_id = $1
        ORDER BY id ASC
        `,
        [userId]);

        res.status(200).json({
            trips: result.rows
        });
    }
    catch (error) {
        console.error("여행 목록 조회 오류", error);
        res.status(500).json({
            message: "여행 목록을 불러오지 못했습니다"
        });
    }


});

// 여행 생성 API
app.post("/api/trips", async (req, res) => {
    const {
        title,
        location,
        startDate,
        endDate
    } = req.body;

    if (!title || !location || !startDate || !endDate) {
        return res.status(400).json({
            message: "여행 정보를 모두 입력해 주세요."
        });
    }



    try {
        //서버에 저장된 세션에서 userId를 꺼내옴 

        const userId = req.session.userId;
        const result = await pool.query(
            `
            INSERT INTO trips (
                user_id,
                title,
                location,
                start_date,
                end_date
            )
            VALUES ($1, $2, $3, $4, $5)
            RETURNING
                id,
                title,
                location,
                start_date AS "startDate",
                end_date AS "endDate",
                created_at AS "createdAt",
                end_date - start_date AS duration
            `,
            [
                userId,
                title,
                location,
                startDate,
                endDate
            ]
        );

        const newTrip = result.rows[0];

        res.status(201).json({
            message: "여행이 저장되었습니다.",
            trip: newTrip
        });
    } catch (error) {
        console.error("여행 생성 오류:", error);
        console.log(req.session);
        res.status(500).json({

            message: "여행을 저장하지 못했습니다."
        });
    }
});



app.delete("/api/trips/:tripId", async (req, res) => {
    try {
        const tripId = Number(req.params.tripId);
        const userId = req.session.userId;


        const result = await pool.query(
            `
            DELETE FROM trips
            WHERE id = $1
            AND user_id = $2

            RETURNING
                id,
                title,
                location,
                start_date AS "startDate",
                end_date AS "endDate",
                created_at AS "createdAt"
            `
            ,
            [tripId,userId]
        );
        if (result.rows.length === 0) {
            return res.status(404).json({
                message: "해당 tripId를 찾을 수 없습니다."
            });
        }

        res.status(200).json({
            message: "여행이 삭제되었습니다",
            trip: result.rows[0]
        });
    }
    catch (error) {
        console.error("여행 삭제 오류 : ", error);

        res.status(500).json({
            message: "여행을 삭제하던 중 오류가 발생하였습니다."
        });
    }
});


/////////////////////////////////////////////////////////////


/////////////////////////////////////////////////////////////
//여행 기록 관련 api

app.get("/api/trips/:tripId/records", async (req, res) => {
    try {
        const tripId = Number(req.params.tripId);
        const userId = req.session.userId;

        if (Number.isNaN(tripId)) {
            return res.status(400).json({
                message: "tripId는 숫자여야합니다"
            });
        }

        //지금 고른 기록이 로그인한 유저의 기록인지 확인
        const tripResult = await pool.query(
            `
                SELECT id
                FROM trips
                WHERE id = $1
                AND user_id = $2
            ` ,
            [tripId, userId]
        );

        if (tripResult.rows.length === 0) {
            return res.status(404).json({
                message: "해당 tripId를 찾을 수 없습니다."
            })
        }

        const recordResult = await pool.query(
            `
                SELECT 
                    id,
                    trip_id AS "tripId",
                    comment,
                    image_path AS "imagePath",
                    created_at AS "createdAt"
                FROM records
                WHERE trip_id = $1
            `,
            [tripId]
        );
        res.status(200).json({
            //해당하는 result 배열을 전부 보내야함
            records: recordResult.rows
        });
    }
    catch (error) {
        console.error("오류가 발생하였습니다", error);
        res.status(500).json({
            message: "기록 조회 중 오류 발생"
        })
    }
});

app.post("/api/trips/:selectedTripId/records", upload.single("image"), async (req, res) => {
    try {
        const tripId = Number(req.params.selectedTripId);
        const userId = req.session.userId;

        const tripResult = await pool.query(
            `
                SELECT id
                FROM trips
                WHERE id = $1
                AND user_id = $2
            `
            , [tripId, userId]
        );


        // console.log("===== 기록 생성 요청 =====");
        //     console.log("Content-Type:", req.headers["content-type"]);
        //     console.log("req.body:", req.body);
        //     console.log("req.file:", req.file);
        //     console.log("uploadDir:", uploadDir);

        if (tripResult.rows.length == 0) {
            return res.status(404).json({
                message: "해당 tripId를 찾을 수 없습니다."
            });
        }

        const comment = req.body.comment;
        const imagePath = req.file ? `/uploads/${req.file.filename}` : null;

        const recordResult = await pool.query(`
    INSERT INTO records (
        trip_id,
        comment,
        image_path
    )
    SELECT
        id,
        $2,
        $3
    FROM trips
    WHERE id = $1
      AND user_id = $4
    RETURNING
        id,
        trip_id AS "tripId",
        comment,
        image_path AS "imagePath",
        created_at AS "createdAt"
`, [
            tripId,
            comment,
            imagePath,
            userId
        ]);
        res.status(201).json({
            message: "기록이 저장되었습니다.",
            record: recordResult.rows[0]
        });
    }
    catch (error) {
        console.error("기록 생성 오류 : ", error);

        res.status(500).json({
            message: "기록을 생성하던 중 오류가 발생하였습니다 ."
        })
    }
});

app.delete("/api/trips/:tripId/records/:recordId", async (req, res) => {
    const tripId = Number(req.params.tripId);
    const recordId = Number(req.params.recordId);


    if (Number.isNaN(tripId) || Number.isNaN(recordId)) {
        return res.status(400).json({
            message: "tripId 또는 recordId 중 하나가 숫자가 아닙니다."
        });
    }

    try {
        const result = await pool.query(
            `
                DELETE FROM records
                WHERE id = $1
                AND trip_id = $2
                RETURNING
                    id,
                    trip_id AS "tripId",
                    comment,
                    image_path AS "imagePath",
                    created_at AS "createdAt"
                
            `
            ,
            [recordId, tripId]
        );
        if (result.rows.length == 0) {
            return res.status(404).json({
                message: "삭제할 기록을 찾을 수 없습니다"
            });
        }

        const deletedRecord = result.rows[0];

        if (deletedRecord.imagePath) {
            const imageFileName = path.basename(
                deletedRecord.imagePath
            );

            const imageFilePath = path.join(
                uploadDir,
                imageFileName
            );

            try {
                await fs.promises.unlink(imageFilePath);
            }
            catch (fileError) {
                // 파일이 그 자리에 없는 것 괜찮음,다만 그 외 다른 에러
                // 권한이 없거나 그 파일이 사용 중이거나 하는 오류를 알려주기 위해 넣음
                if (fileError.code !== "ENOENT") {
                    console.error(
                        "이미지 파일 삭제 실패",
                        fileError
                    );
                }
            }

        }


        return res.status(200).json({
            message: "기록이 삭제되었습니다.",
            record: deletedRecord
        });
    }
    catch (error) {
        console.error("기록 삭제 실패 : ", error);

        return res.status(500).json({
            message: "기록을 삭제하는 중 서버 오류가 발생하였습니다."
        });
    }
});

app.put("/api/trips/:tripId/records/:recordId", upload.single("image"), async (req, res) => {
    let databaseUpdated = false;

    try {
        const tripId = Number(req.params.tripId);
        const recordId = Number(req.params.recordId);

        if (Number.isNaN(tripId) || Number.isNaN(recordId)) {
            if (req.file) {
                try {
                    await fs.promises.unlink(req.file.path);
                }
                catch (fileError) {
                    //이미지가 이미 삭제된 경우에는 오류 처리를 안함
                    if (fileError !== "ENOENT") {
                        console.error("이미지 잘못 저장 됨", fileError);
                    }
                }
            }

            return res.status(400).json({
                message: "tripId와 recordId 중 하나가 숫자가 아닙니다"
            });
        }

        const newComment = req.body.comment?.trim() || null;

        const newImagePath = req.file ? `/uploads/${req.file.filename}` : null;

        if (!newComment && !newImagePath) {
            return res.status(400).json({
                message: "댓글이나 사진 중 하나는 입력해야합니다."
            });
        }

        const originRecord = await pool.query(
            `
                    SELECT
                        image_path
                    FROM records
                    WHERE id = $1
                    AND trip_id = $2
                `
            , [recordId, tripId]
        );

        //수정할 기록이 없는 경우
        if (originRecord.rows.length == 0) {
            await deleteFileIfExists(
                req.file?.path,
                "새 이미지 정리 실패"
            );

            return res.status(404).json({
                message: "수정할 기록을 찾을 수 없습니다."
            });
        }

        const oldImagePath = originRecord.rows[0].imagePath;

        const updateResult = await pool.query(
            `
                    UPDATE records
                    SET
                        comment = $1,
                        image_path = $2
                    WHERE id = $3
                    AND trip_id = $4
                `,
            [
                newComment,
                newImagePath,
                recordId,
                tripId
            ]
        );

        if (updateResult.rowCount == 0) {
            await deleteFileIfExists(
                req.file?.path,
                "기록이 이미 삭제되었습니다"
            );

            return res.status(404).json({
                message: "수정할 기록을 찾을 수 없습니다/"
            });
        }

        if (oldImagePath) {
            const oldImageFileName = path.basename(oldImagePath);
            const oldImageFilePath = path.join(uploadDir, oldImageFileName);

            await deleteFileIfExists(oldImageFilePath, "기존 이미지 삭제 실패");
        }

        return res.status(200).json({
            message: "기록이 수정되었습니다"
        });
    }
    catch (error) {
        console.error("에러 발생 ! ", error);
        return res.status(500).json({
            message: "기록을 수정하던 중 오류가 발생하였습니다"
        });
    }
});


/////////////////////////////////////////////////////////////

async function startServer() {
    try {
        await pool.query("SELECT 1");

        app.listen(PORT, () => {
            console.log(`서버 실행: http://localhost:${PORT}`);
            console.log("PostgreSQL 연결 성공");
        });
    } catch (error) {
        console.error("PostgreSQL 연결 실패:", error);
        process.exit(1);
    }
}

startServer();

console.log("현재 실행 폴더:", process.cwd());
console.log("DB_PASSWORD 자료형:", typeof process.env.DB_PASSWORD);
console.log("DB_NAME:", process.env.DB_NAME);


