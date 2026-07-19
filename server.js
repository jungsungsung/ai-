const express = require("express");
const multer = require("multer");

const upload = multer({ dest: "uploads/" });
const path = require("path");
const fs = require("fs");

const app = express();
const PORT = 3000;

let trips = [];
let nextTripId = 0;
let nextRecordId = 0;



app.use(express.json());
// app.use(express.urlencoded);
// app.use(express.static("front"));
app.use(
    express.static(path.join(__dirname, "front"))
);
app.use("/uploads", express.static("uploads"));


// app.get("/",(req,res)=>{
//     console.log("여행 기록 서버 실행 중");
//     res.redirect("index.html");
// });


app.get("/api/trips",(req,res)=>{
    res.json({
        trips:trips
    });
});     

app.get("/api/trips/:tripId/records",(req,res)=>{
    const tripId = Number(req.params.tripId);
    const tripIndex = trips.findIndex((trip)=>trip.id == tripId);

    if(tripIndex == -1){
        return res.status(404).json({
            message:"일치하는 tripId를 찾을 수 없습니다"
        });
    }

    res.status(200).json({
        message : "해당 여행을 불러왔습니다",
        records : trips[tripIndex].records
    });
});

app.post("/api/trips",(req,res)=>{  
    const {title,location,startDate,endDate} = req.body;

    const newTrip = {
        id:nextTripId,
        title:title,
        location:location,
        startDate:startDate,
        endDate:endDate,
        createdAt:new Date().toISOString(),
        duration:(new Date(endDate)-new Date(startDate)) / (1000*60*60*24),
        records : []
    };

    trips.push(newTrip) ;
    nextTripId++;
    

    res.status(201).json({
        message:"여행이 저장되었습니다",
        trip:newTrip
    });
});

app.post("/api/trips/:selectedTripId/records",upload.single("image"),(req,res)=>{

    //요청 패스에서 trip id 를 가져온 후 실제로 trips 배열에 해당 id가 있는지 확인
    const tripId = Number(req.params.selectedTripId);
    const tripIndex = trips.findIndex((trip)=>trip.id === tripId);

    if(tripIndex == -1){
        return res.status(404).json({
            message:"해당 trip id를 찾을 수 없습니다"
        });
    }

    const newRecord ={
        id : nextRecordId,
        comment : req.body.comment,
        imagePath: req.file? `/uploads/${req.file.filename}` : null,
        createdAt : new Date().toISOString()
    };

    trips[tripIndex].records.push(newRecord);
    nextRecordId++;

    res.status(201).json({
        message : "여행 기록이 저장되었습니다"
    });
});

app.delete("/api/trips/:tripId",(req,res)=>{
    const tripId = Number(req.params.tripId);

    const tripIndex = trips.findIndex((trip)=>{
        return trip.id === tripId
    });

    if(tripIndex == -1){
        return res.status(404).json({
            message:"해당 trip id를 찾을 수 없습니다",
        });
    }
    
    const deletedTrip = trips.splice(tripIndex,1);

    res.json({
        message:"여행 기록이 삭제되었습니다",
        trip:deletedTrip[0]
    });
})

app.delete("/api/trips/:tripId/records/:recordId", (req, res) => {
    const tripId = Number(req.params.tripId);
    const recordId = Number(req.params.recordId);

    const tripIndex = trips.findIndex((trip) => trip.id === tripId);

    if (tripIndex === -1) {
        return res.status(404).json({
            message: "해당 tripId를 가진 여행을 찾을 수 없습니다."
        });
    }

    const recordIndex = trips[tripIndex].records.findIndex(
        (record) => record.id === recordId
    );

    if (recordIndex === -1) {
        return res.status(404).json({
            message: "해당 recordId를 가진 기록을 찾을 수 없습니다."
        });
    }

    const [deletedRecord] = trips[tripIndex].records.splice(recordIndex, 1);

    // 실제 파일에서 삭제
    if (deletedRecord.file) {
    fs.unlink(deletedRecord.file, (error) => {
        if (!error) {
            console.log("이미지 파일 삭제 성공");
            return;
        }

        if (error.code === "ENOENT") {
            console.log("삭제할 이미지 파일이 이미 없습니다.");
            return;
        }

        console.error("이미지 파일 삭제 실패:", error);
    });
}

    return res.status(200).json({
        message: "기록이 삭제되었습니다.",
        record: deletedRecord
    });
});

// app.delete("api/trips")



app.patch("/api/trips/:tripId/records/:recordId",upload.single("image"),(req,res)=>{
    const tripId = Number(req.params.tripId);
    const recordId = Number(req.params.recordId);

    const trip = trips.find( (trip) => trip.id === tripId);
    if(!trip){
        return res.status(404).json({
            message:"해당 tripId를 찾을 수 없습니다"
        });
    }

    let record = trip.records.find((record)=> record.id === recordId);
    if(!record){
        return res.status(404).json({
            message:"해당 recordId를 찾을 수 없습니다"
        });
    }

    

    if(req.body.comment !== undefined){
        record.comment = req.body.comment;
    }
    if(req.file){
        record.imagePath = `/uploads/${req.file.filename}`;
    }

    res.status(200).json({
        message:"여행 기록이 수정되었습니다",
        record : record
    });
});

app.listen(PORT,()=>{
    console.log(`서버 실행 중 : http://localhost:${PORT}`);
    // console.log("현재 실행 위치:", process.cwd());
});

//app.listen은 서버를 실행시키는 건가?
//app.get("/") 이거는 / 요청패스에 대한 응답으로  알고 있는데 정확히 뭐지