const bcrypt = require('bcryptjs');
const {
  User,
  Student,
  Faculty,
  Classroom,
  Laboratory,
  Division,
  Subject,
  Timetable,
  SystemLog,
  ensureCollectionsAndIndexes
} = require('../models');
const { timeToMinutes } = require('../utils/time');

const DEMO_PASSWORD_PLAIN = 'RoomSync@Demo123';

const FACULTY_SEED = [
  {
    facultyId: 'FAC001',
    name: 'Dr. Rajeshwari Kulkarni',
    email: 'hod.cse@roomsync.demo',
    designation: 'Professor & HOD',
    isHOD: true,
    role: 'HOD',
    phone: '+91-9800000001',
    specialization: 'Distributed Systems & Cloud Architecture'
  },
  {
    facultyId: 'FAC002',
    name: 'Prof. Arvind Deshmukh',
    email: 'arvind.deshmukh@roomsync.demo',
    designation: 'Associate Professor',
    isHOD: false,
    role: 'FACULTY',
    phone: '+91-9800000002',
    specialization: 'Software Engineering'
  },
  {
    facultyId: 'FAC003',
    name: 'Dr. Meenakshi Iyer',
    email: 'meenakshi.iyer@roomsync.demo',
    designation: 'Professor',
    isHOD: false,
    role: 'FACULTY',
    phone: '+91-9800000003',
    specialization: 'Computer Networks & Security'
  },
  {
    facultyId: 'FAC004',
    name: 'Prof. Siddharth Nair',
    email: 'siddharth.nair@roomsync.demo',
    designation: 'Assistant Professor',
    isHOD: false,
    role: 'FACULTY',
    phone: '+91-9800000004',
    specialization: 'Database Management Systems'
  },
  {
    facultyId: 'FAC005',
    name: 'Dr. Kavitha Rao',
    email: 'kavitha.rao@roomsync.demo',
    designation: 'Associate Professor',
    isHOD: false,
    role: 'FACULTY',
    phone: '+91-9800000005',
    specialization: 'Automata & Compiler Design'
  },
  {
    facultyId: 'FAC006',
    name: 'Prof. Vikramaditya Sharma',
    email: 'vikram.sharma@roomsync.demo',
    designation: 'Assistant Professor',
    isHOD: false,
    role: 'FACULTY',
    phone: '+91-9800000006',
    specialization: 'Artificial Intelligence & Machine Learning'
  },
  {
    facultyId: 'FAC007',
    name: 'Prof. Ananya Chatterjee',
    email: 'ananya.chatterjee@roomsync.demo',
    designation: 'Assistant Professor',
    isHOD: false,
    role: 'FACULTY',
    phone: '+91-9800000007',
    specialization: 'Data Engineering & NoSQL'
  },
  {
    facultyId: 'FAC008',
    name: 'Prof. Rohan Verma',
    email: 'rohan.verma@roomsync.demo',
    designation: 'Assistant Professor',
    isHOD: false,
    role: 'FACULTY',
    phone: '+91-9800000008',
    specialization: 'Network Protocols & IoT'
  },
  {
    facultyId: 'FAC009',
    name: 'Dr. Priya Menon',
    email: 'priya.menon@roomsync.demo',
    designation: 'Associate Professor',
    isHOD: false,
    role: 'FACULTY',
    phone: '+91-9800000009',
    specialization: 'Cloud Computing & Virtualization'
  },
  {
    facultyId: 'FAC010',
    name: 'Prof. Karthik Bhat',
    email: 'karthik.bhat@roomsync.demo',
    designation: 'Assistant Professor',
    isHOD: false,
    role: 'FACULTY',
    phone: '+91-9800000010',
    specialization: 'Operating Systems & DevOps'
  },
  {
    facultyId: 'FAC011',
    name: 'Niyas Nadaf',
    email: 'niyasnadaf@gmail.com',
    designation: 'Faculty',
    isHOD: false,
    role: 'FACULTY',
    phone: '',
    specialization: ''
  },
  {
    facultyId: 'FAC012',
    name: 'Satvik P C',
    email: 'satvikpc217@gmail.com',
    designation: 'Faculty',
    isHOD: false,
    role: 'FACULTY',
    phone: '',
    specialization: ''
  }
];

const CLASSROOM_SEED = [
  {
    roomCode: 'ROOM-101',
    roomNumber: '101',
    name: 'Room 101 (Demo Free Classroom)',
    floor: 1,
    capacity: 60,
    operationalStatus: 'ACTIVE',
    isBookable: true,
    isInitiallyFree: true,
    unavailableReason: null,
    facilities: ['Projector', 'Smart Board', 'Wi-Fi', 'AC']
  },
  {
    roomCode: 'ROOM-102',
    roomNumber: '102',
    name: 'Room 102 (Demo Free Classroom)',
    floor: 1,
    capacity: 60,
    operationalStatus: 'ACTIVE',
    isBookable: true,
    isInitiallyFree: true,
    unavailableReason: null,
    facilities: ['Projector', 'Whiteboard', 'Wi-Fi', 'AC']
  },
  {
    roomCode: 'ROOM-103',
    roomNumber: '103',
    name: 'Room 103 (Demo Free Classroom)',
    floor: 1,
    capacity: 60,
    operationalStatus: 'ACTIVE',
    isBookable: true,
    isInitiallyFree: true,
    unavailableReason: null,
    facilities: ['Projector', 'Audio System', 'Wi-Fi']
  },
  {
    roomCode: 'ROOM-104',
    roomNumber: '104',
    name: 'Room 104 (CSE 5th Sem Division A Hall)',
    floor: 1,
    capacity: 65,
    operationalStatus: 'ACTIVE',
    isBookable: true,
    isInitiallyFree: false,
    unavailableReason: null,
    facilities: ['Dual Projector', 'Smart Board', 'Audio System', 'AC']
  },
  {
    roomCode: 'ROOM-105',
    roomNumber: '105',
    name: 'Room 105 (Department Core Schedule)',
    floor: 2,
    capacity: 60,
    operationalStatus: 'OCCUPIED_BY_CONFIG',
    isBookable: false,
    isInitiallyFree: false,
    unavailableReason: 'Occupied by parallel 3rd Semester timetable configuration',
    facilities: ['Projector', 'Whiteboard']
  },
  {
    roomCode: 'ROOM-106',
    roomNumber: '106',
    name: 'Room 106 (Department Core Schedule)',
    floor: 2,
    capacity: 60,
    operationalStatus: 'OCCUPIED_BY_CONFIG',
    isBookable: false,
    isInitiallyFree: false,
    unavailableReason: 'Occupied by parallel 7th Semester timetable configuration',
    facilities: ['Projector', 'Whiteboard']
  },
  {
    roomCode: 'ROOM-107',
    roomNumber: '107',
    name: 'Room 107 (Seminar & Assessment Room)',
    floor: 2,
    capacity: 80,
    operationalStatus: 'RESERVED',
    isBookable: false,
    isInitiallyFree: false,
    unavailableReason: 'Reserved by department configuration for internal assessments',
    facilities: ['Projector', 'Podium', 'PA System']
  },
  {
    roomCode: 'ROOM-108',
    roomNumber: '108',
    name: 'Room 108 (Maintenance)',
    floor: 3,
    capacity: 60,
    operationalStatus: 'MAINTENANCE',
    isBookable: false,
    isInitiallyFree: false,
    unavailableReason: 'Electrical & projector lamp maintenance',
    facilities: ['Whiteboard']
  },
  {
    roomCode: 'ROOM-109',
    roomNumber: '109',
    name: 'Room 109 (Maintenance)',
    floor: 3,
    capacity: 60,
    operationalStatus: 'MAINTENANCE',
    isBookable: false,
    isInitiallyFree: false,
    unavailableReason: 'HVAC servicing in progress',
    facilities: ['Projector', 'Whiteboard']
  },
  {
    roomCode: 'ROOM-110',
    roomNumber: '110',
    name: 'Room 110 (Unavailable)',
    floor: 3,
    capacity: 45,
    operationalStatus: 'UNAVAILABLE',
    isBookable: false,
    isInitiallyFree: false,
    unavailableReason: 'Temporarily closed for smart-classroom upgrade',
    facilities: ['Whiteboard']
  }
];

const LABORATORY_SEED = [
  {
    labCode: 'LAB-201',
    labNumber: '201',
    name: 'Lab 201 - DBMS & Data Engineering Lab',
    floor: 2,
    capacity: 35,
    workstations: 35,
    operationalStatus: 'ACTIVE',
    isBookable: true,
    softwareStack: ['MongoDB Compass', 'PostgreSQL', 'Node.js', 'VS Code'],
    inChargeFacultyIdKey: 'FAC004'
  },
  {
    labCode: 'LAB-202',
    labNumber: '202',
    name: 'Lab 202 - Computer Networks & Security Lab',
    floor: 2,
    capacity: 35,
    workstations: 35,
    operationalStatus: 'ACTIVE',
    isBookable: true,
    softwareStack: ['Wireshark', 'Cisco Packet Tracer', 'NS3', 'Python'],
    inChargeFacultyIdKey: 'FAC003'
  },
  {
    labCode: 'LAB-203',
    labNumber: '203',
    name: 'Lab 203 - Operating Systems & Linux Lab',
    floor: 2,
    capacity: 30,
    workstations: 30,
    operationalStatus: 'ACTIVE',
    isBookable: true,
    softwareStack: ['Ubuntu LTS', 'GCC', 'Docker', 'QEMU'],
    inChargeFacultyIdKey: 'FAC010'
  },
  {
    labCode: 'LAB-204',
    labNumber: '204',
    name: 'Lab 204 - AI & Machine Learning Lab',
    floor: 3,
    capacity: 30,
    workstations: 30,
    operationalStatus: 'ACTIVE',
    isBookable: true,
    softwareStack: ['Python', 'PyTorch', 'JupyterLab', 'CUDA Toolkit'],
    inChargeFacultyIdKey: 'FAC006'
  },
  {
    labCode: 'LAB-205',
    labNumber: '205',
    name: 'Lab 205 - Cloud & Distributed Systems Lab',
    floor: 3,
    capacity: 30,
    workstations: 30,
    operationalStatus: 'ACTIVE',
    isBookable: true,
    softwareStack: ['Node.js', 'MongoDB Atlas CLI', 'Kubernetes', 'Terraform'],
    inChargeFacultyIdKey: 'FAC009'
  }
];

const SUBJECT_SEED = [
  {
    subjectCode: '21CS51',
    name: 'Software Engineering & Project Management',
    shortName: 'SEPM',
    type: 'THEORY',
    credits: 4,
    facultyIdKey: 'FAC002'
  },
  {
    subjectCode: '21CS52',
    name: 'Computer Networks',
    shortName: 'CN',
    type: 'THEORY',
    credits: 4,
    facultyIdKey: 'FAC003'
  },
  {
    subjectCode: '21CS53',
    name: 'Database Management Systems',
    shortName: 'DBMS',
    type: 'THEORY',
    credits: 4,
    facultyIdKey: 'FAC004'
  },
  {
    subjectCode: '21CS54',
    name: 'Automata Theory & Compiler Design',
    shortName: 'ATCD',
    type: 'THEORY',
    credits: 3,
    facultyIdKey: 'FAC005'
  },
  {
    subjectCode: '21CS55',
    name: 'Artificial Intelligence & Machine Learning',
    shortName: 'AIML',
    type: 'THEORY',
    credits: 3,
    facultyIdKey: 'FAC006'
  },
  {
    subjectCode: '21CSL56',
    name: 'Database Management Systems Lab',
    shortName: 'DBMS Lab',
    type: 'LAB',
    credits: 2,
    facultyIdKey: 'FAC007'
  },
  {
    subjectCode: '21CSL57',
    name: 'Computer Networks Lab',
    shortName: 'CN Lab',
    type: 'LAB',
    credits: 2,
    facultyIdKey: 'FAC008'
  },
  {
    subjectCode: '21CS58',
    name: 'Cloud Computing & Distributed Systems',
    shortName: 'CCDS',
    type: 'THEORY',
    credits: 3,
    facultyIdKey: 'FAC009'
  }
];

function buildTimetableSchedule() {
  const days = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'];
  const theorySlots = [
    { startTime: '09:00', endTime: '10:00' },
    { startTime: '10:00', endTime: '11:00' },
    { startTime: '11:15', endTime: '12:15' },
    { startTime: '12:15', endTime: '13:15' },
    { startTime: '14:00', endTime: '15:00' },
    { startTime: '15:00', endTime: '16:00' },
    { startTime: '16:00', endTime: '17:00' }
  ];
  const theorySubjects = ['21CS51', '21CS52', '21CS53', '21CS54', '21CS55', '21CS58'];

  const entries = [];
  days.forEach((day, dayIdx) => {
    theorySlots.forEach((slot, slotIdx) => {
      const subjectCode = theorySubjects[(dayIdx + slotIdx) % theorySubjects.length];
      entries.push({
        slotCode: `TT-CSE5A-${day.slice(0, 3)}-${slot.startTime.replace(':', '')}-R104`,
        dayOfWeek: day,
        startTime: slot.startTime,
        endTime: slot.endTime,
        subjectCode,
        resourceType: 'CLASSROOM',
        resourceCode: 'ROOM-104'
      });
    });
  });

  // Two afternoon lab sessions in LAB-201 and LAB-202
  entries.push({
    slotCode: 'TT-CSE5A-TUE-1400-L201',
    dayOfWeek: 'TUESDAY',
    startTime: '14:00',
    endTime: '16:00',
    subjectCode: '21CSL56',
    resourceType: 'LABORATORY',
    resourceCode: 'LAB-201'
  });
  entries.push({
    slotCode: 'TT-CSE5A-THU-1400-L202',
    dayOfWeek: 'THURSDAY',
    startTime: '14:00',
    endTime: '16:00',
    subjectCode: '21CSL57',
    resourceType: 'LABORATORY',
    resourceCode: 'LAB-202'
  });

  return entries;
}

/**
 * Idempotent seed script using stable upserts.
 * Never drops the database, never deletes collections, and preserves booking history.
 */
async function seedDatabase() {
  await ensureCollectionsAndIndexes();

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD_PLAIN, 10);

  // 1. Admin user (idempotent upsert)
  await User.findOneAndUpdate(
    { email: 'admin@roomsync.demo' },
    {
      $setOnInsert: {
        name: 'System Administrator (Demo)',
        email: 'admin@roomsync.demo',
        passwordHash,
        role: 'ADMIN',
        department: 'CSE',
        isActive: true,
        isDemoData: true
      }
    },
    { upsert: true, new: true }
  );

  // 2. Faculty members + linked User accounts
  const facultyMap = new Map();
  for (const fac of FACULTY_SEED) {
    const facultyDoc = await Faculty.findOneAndUpdate(
      { facultyId: fac.facultyId },
      {
        $set: {
          name: fac.name,
          email: fac.email,
          department: 'CSE',
          designation: fac.designation,
          isHOD: fac.isHOD,
          phone: fac.phone,
          specialization: fac.specialization,
          isActive: true,
          isDemoData: true
        }
      },
      { upsert: true, new: true }
    );

    const userDoc = await User.findOneAndUpdate(
      { email: fac.email },
      {
        $set: {
          name: fac.name,
          role: fac.role,
          department: 'CSE',
          facultyRef: facultyDoc._id,
          isActive: true,
          isDemoData: true
        },
        $setOnInsert: {
          passwordHash
        }
      },
      { upsert: true, new: true }
    );

    if (!facultyDoc.userId || facultyDoc.userId.toString() !== userDoc._id.toString()) {
      facultyDoc.userId = userDoc._id;
      await facultyDoc.save();
    }

    facultyMap.set(fac.facultyId, facultyDoc);
  }

  // 3. 10 Classrooms (exactly 3 initially free: Room 101, Room 102, Room 103)
  const classroomMap = new Map();
  for (const room of CLASSROOM_SEED) {
    const roomDoc = await Classroom.findOneAndUpdate(
      { roomCode: room.roomCode },
      {
        $set: {
          roomNumber: room.roomNumber,
          name: room.name,
          department: 'CSE',
          building: 'Academic Block A',
          floor: room.floor,
          capacity: room.capacity,
          operationalStatus: room.operationalStatus,
          isBookable: room.isBookable,
          isInitiallyFree: room.isInitiallyFree,
          unavailableReason: room.unavailableReason,
          facilities: room.facilities,
          isDemoData: true
        }
      },
      { upsert: true, new: true }
    );
    classroomMap.set(room.roomCode, roomDoc);
  }

  // 4. 5 Laboratories
  const labMap = new Map();
  for (const lab of LABORATORY_SEED) {
    const inCharge = facultyMap.get(lab.inChargeFacultyIdKey);
    const labDoc = await Laboratory.findOneAndUpdate(
      { labCode: lab.labCode },
      {
        $set: {
          labNumber: lab.labNumber,
          name: lab.name,
          department: 'CSE',
          building: 'CS Lab Block',
          floor: lab.floor,
          capacity: lab.capacity,
          workstations: lab.workstations,
          operationalStatus: lab.operationalStatus,
          isBookable: lab.isBookable,
          softwareStack: lab.softwareStack,
          inChargeFacultyId: inCharge ? inCharge._id : null,
          isDemoData: true
        }
      },
      { upsert: true, new: true }
    );
    labMap.set(lab.labCode, labDoc);
  }

  // 5. Single Division (CSE, 5th Semester, Division A)
  const divisionDoc = await Division.findOneAndUpdate(
    { divisionCode: 'CSE-5A' },
    {
      $set: {
        name: 'Division A',
        department: 'CSE',
        semester: 5,
        semesterLabel: '5th Semester',
        academicYear: '2026-27',
        classAdvisorId: facultyMap.get('FAC002')._id,
        primaryClassroomId: classroomMap.get('ROOM-104')._id,
        studentStrength: 50,
        isActive: true,
        isDemoData: true
      }
    },
    { upsert: true, new: true }
  );

  // 6. 50 Sample Students + linked User accounts
  for (let i = 1; i <= 50; i += 1) {
    const padded = String(i).padStart(3, '0');
    const usn = `1CR24CS${padded}`;
    const email = `student${padded}.cse5a@roomsync.demo`;
    const studentName = `Demo Student ${padded} (CSE 5A)`;

    const studentDoc = await Student.findOneAndUpdate(
      { usn },
      {
        $set: {
          name: studentName,
          email,
          department: 'CSE',
          semester: 5,
          semesterLabel: '5th Semester',
          divisionId: divisionDoc._id,
          rollNumber: i,
          isActive: true,
          isDemoData: true
        }
      },
      { upsert: true, new: true }
    );

    const studentUser = await User.findOneAndUpdate(
      { email },
      {
        $set: {
          name: studentName,
          role: 'STUDENT',
          department: 'CSE',
          studentRef: studentDoc._id,
          isActive: true,
          isDemoData: true
        },
        $setOnInsert: {
          passwordHash
        }
      },
      { upsert: true, new: true }
    );

    if (!studentDoc.userId || studentDoc.userId.toString() !== studentUser._id.toString()) {
      studentDoc.userId = studentUser._id;
      await studentDoc.save();
    }
  }

  // 7. 8 Subjects
  const subjectMap = new Map();
  for (const subj of SUBJECT_SEED) {
    const facDoc = facultyMap.get(subj.facultyIdKey);
    const subjectDoc = await Subject.findOneAndUpdate(
      { subjectCode: subj.subjectCode },
      {
        $set: {
          name: subj.name,
          shortName: subj.shortName,
          department: 'CSE',
          semester: 5,
          semesterLabel: '5th Semester',
          divisionId: divisionDoc._id,
          type: subj.type,
          credits: subj.credits,
          facultyId: facDoc._id,
          isDemoData: true
        }
      },
      { upsert: true, new: true }
    );
    subjectMap.set(subj.subjectCode, subjectDoc);
  }

  // 8. One Weekly Timetable
  const scheduleEntries = buildTimetableSchedule();
  for (const entry of scheduleEntries) {
    const subjectDoc = subjectMap.get(entry.subjectCode);
    const isClassroom = entry.resourceType === 'CLASSROOM';
    const resourceDoc = isClassroom
      ? classroomMap.get(entry.resourceCode)
      : labMap.get(entry.resourceCode);

    await Timetable.findOneAndUpdate(
      { slotCode: entry.slotCode },
      {
        $set: {
          divisionId: divisionDoc._id,
          department: 'CSE',
          semester: 5,
          dayOfWeek: entry.dayOfWeek,
          startTime: entry.startTime,
          endTime: entry.endTime,
          startMinute: timeToMinutes(entry.startTime),
          endMinute: timeToMinutes(entry.endTime),
          subjectId: subjectDoc._id,
          facultyId: subjectDoc.facultyId,
          resourceType: entry.resourceType,
          resourceId: resourceDoc._id,
          resourceModel: isClassroom ? 'Classroom' : 'Laboratory',
          resourceCode: entry.resourceCode,
          isOfficialClass: true,
          isActive: true,
          isDemoData: true
        }
      },
      { upsert: true, new: true }
    );
  }

  // Record idempotent seed marker in systemlogs (upsert by action+message key)
  await SystemLog.findOneAndUpdate(
    { action: 'DEMO_SEED_COMPLETED', entityType: 'Division', entityId: divisionDoc._id },
    {
      $set: {
        level: 'INFO',
        actorRole: 'SYSTEM',
        message: 'Idempotent single-division CSE 5th Semester demo dataset verified/seeded.',
        metadata: {
          department: 'CSE',
          semester: '5th Semester',
          divisionCode: 'CSE-5A',
          students: 50,
          faculty: FACULTY_SEED.length,
          classrooms: CLASSROOM_SEED.length,
          initiallyFreeClassrooms: 3,
          laboratories: LABORATORY_SEED.length,
          subjects: SUBJECT_SEED.length,
          timetableSlots: scheduleEntries.length
        },
        isDemoData: true
      }
    },
    { upsert: true, new: true }
  );

  return {
    department: 'CSE',
    semester: '5th Semester',
    divisionCode: 'CSE-5A',
    counts: {
      students: await Student.countDocuments({ isDemoData: true }),
      faculty: await Faculty.countDocuments({ isDemoData: true }),
      classrooms: await Classroom.countDocuments({ isDemoData: true }),
      initiallyFreeClassrooms: await Classroom.countDocuments({
        isDemoData: true,
        isInitiallyFree: true
      }),
      laboratories: await Laboratory.countDocuments({ isDemoData: true }),
      divisions: await Division.countDocuments({ isDemoData: true }),
      subjects: await Subject.countDocuments({ isDemoData: true }),
      timetables: await Timetable.countDocuments({ isDemoData: true })
    }
  };
}

module.exports = {
  DEMO_PASSWORD_PLAIN,
  seedDatabase
};
