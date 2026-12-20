const User = require('./User');
const Student = require('./Student');
const Faculty = require('./Faculty');
const Classroom = require('./Classroom');
const Laboratory = require('./Laboratory');
const Division = require('./Division');
const Subject = require('./Subject');
const Timetable = require('./Timetable');
const Booking = require('./Booking');
const Notification = require('./Notification');
const OverrideHistory = require('./OverrideHistory');
const SystemLog = require('./SystemLog');

const ALL_MODELS = [
  User,
  Student,
  Faculty,
  Classroom,
  Laboratory,
  Division,
  Subject,
  Timetable,
  Booking,
  Notification,
  OverrideHistory,
  SystemLog
];


async function ensureCollectionsAndIndexes() {
  for (const model of ALL_MODELS) {
    await model.createCollection().catch((err) => {
      
      if (err && err.code !== 48 && err.codeName !== 'NamespaceExists') {
        throw err;
      }
    });
    await model.syncIndexes();
  }
}

module.exports = {
  User,
  Student,
  Faculty,
  Classroom,
  Laboratory,
  Division,
  Subject,
  Timetable,
  Booking,
  Notification,
  OverrideHistory,
  SystemLog,
  ALL_MODELS,
  ensureCollectionsAndIndexes
};
