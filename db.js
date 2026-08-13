//app.js에서 postgre sql을 사용할 수 있도록 연결 해주는 파일
//env 파일을 가져와서 app.js에서 postgre sql을 사용할 수 있게 만듬

//.env파일을 읽을 수 있게 하는 라이브러리,
//.env 파일을 읽어서 .process.env로 접근할 수 있음
require("dotenv").config();
            
const { Pool } = require("pg");

let pool;

if(process.env.DATABASE_URL){
    pool = new Pool({
        connectionString : process.env.DATABASE_URL
    });
}
else{
    pool = new Pool({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME
    }); 
}


module.exports = pool;