const express = require("express");

const multer = require("multer");
const upload = multer({ dest: "uploads/" });

const app = express();
const PORT = 3000;

let trips = [];
let nextTripId = 0;
let nextRecordId = 0;

app.use(express.json());


app.get("/",(req,res)=>{
    res.send("여행 기록 서버 실행 중");
});


app.get("/api/trips",(req,res)=>{
    res.json({
        trips:trips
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

    trips.push(newTrip);

    nexttripId++;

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
        imagePath : req.file ? req.file.path : null,
        createdAt : new Date().toISOString()
    };

    trips[tripIndex].records.push(newRecord);
    nextRecordId++;

    req.status(201).json({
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

app.listen(PORT,()=>{
    console.log(`서버 실행 중 : http://localhost:${PORT}`);
});

//app.listen은 서버를 실행시키는 건가?
//app.get("/") 이거는 / 요청패스에 대한 응답으로  알고 있는데 정확히 뭐지