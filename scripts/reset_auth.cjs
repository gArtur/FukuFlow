const { db } = require('../server/db');

function resetAuth() {
    console.log('Resetting authentication...');
    try {
        db.run('DELETE FROM auth WHERE id = 1');
        console.log('Authentication reset. You will see the Setup screen next time.');
    } catch (err) {
        console.error('Error resetting auth:', err);
    } finally {
        db.close();
    }
}

resetAuth();
