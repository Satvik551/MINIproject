const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const bcrypt = require('bcryptjs');
const { connectDB, disconnectDB } = require('../config/db');
const { Faculty, User } = require('../models');

const INITIAL_PASSWORD = 'RoomSync@Demo123';
const ACCOUNTS = [
  { facultyId: 'FAC011', name: 'Niyas Nadaf', email: 'niyasnadaf@gmail.com' },
  { facultyId: 'FAC012', name: 'Satvik P C', email: 'satvikpc217@gmail.com' }
];

async function syncAccount(account, passwordHash) {
  const [byEmail, byFacultyId] = await Promise.all([
    Faculty.findOne({ email: account.email }),
    Faculty.findOne({ facultyId: account.facultyId })
  ]);
  if (byEmail && byFacultyId && byEmail._id.toString() !== byFacultyId._id.toString()) {
    throw new Error(`Conflicting faculty records exist for ${account.email} and ${account.facultyId}; no records were merged.`);
  }

  const existingFaculty = byEmail || byFacultyId;
  const faculty = existingFaculty
    ? await Faculty.findByIdAndUpdate(existingFaculty._id, {
        $set: {
          facultyId: existingFaculty.facultyId || account.facultyId,
          name: account.name,
          email: account.email,
          department: 'CSE',
          designation: 'Faculty',
          isHOD: false,
          isActive: true,
          isDemoData: true
        }
      }, { new: true, runValidators: true })
    : await Faculty.create({
        ...account,
        department: 'CSE',
        designation: 'Faculty',
        isHOD: false,
        isActive: true,
        isDemoData: true
      });

  const user = await User.findOneAndUpdate(
    { email: account.email },
    { $set: {
      name: account.name,
      email: account.email,
      passwordHash,
      role: 'FACULTY',
      department: 'CSE',
      facultyRef: faculty._id,
      studentRef: null,
      isActive: true,
      isDemoData: true
    } },
    { upsert: true, new: true, runValidators: true }
  );

  faculty.userId = user._id;
  await faculty.save();
  return { email: account.email, facultyId: faculty.facultyId, role: user.role, linked: faculty.userId.toString() === user._id.toString() };
}

async function main() {
  try {
    await connectDB();
    const passwordHash = await bcrypt.hash(INITIAL_PASSWORD, 10);
    const results = [];
    for (const account of ACCOUNTS) results.push(await syncAccount(account, passwordHash));
    console.log(JSON.stringify({ synced: results }, null, 2));
  } finally {
    await disconnectDB();
  }
}

main().catch((error) => {
  console.error(`Faculty account sync failed: ${error.message}`);
  process.exitCode = 1;
});
