const { db } = require('../server/db');
const { deletePerson } = require('../server/db-helpers');

const USERS_TO_REMOVE = ['Alice', 'Bob', 'Charlie'];

function clearData() {
    console.log('Starting sample data cleanup...');

    try {
        for (const name of USERS_TO_REMOVE) {
            const row = db.get('SELECT id FROM persons WHERE name = ?', [name]);
            if (row) {
                console.log(`Removing user: ${name}...`);
                deletePerson(db, row.id);
                console.log(`Removed ${name} and all associated data.`);
            } else {
                console.log(`User ${name} not found, skipping.`);
            }
        }

        console.log('Cleanup complete!');

    } catch (err) {
        if (err.message.includes('no such table')) {
            console.log('⚠️  Database tables not found. The database appears to be empty or uninitialized.');
            console.log('   Nothing to clear.');
        } else {
            console.error('Error clearing data:', err);
        }
    } finally {
        db.close();
    }
}

clearData();
