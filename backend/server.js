require('dotenv').config();
const express = require('express');
const cors = require('cors');
const connectDB = require('./database');

const app = express();

app.use(cors());
app.use(express.json());

app.get('/', (req, res) => {
	res.json({ status: 'ok', message: 'Backend running' });
});

const start = async () => {
	await connectDB();
	const port = process.env.PORT || 5000;
	app.listen(port, () => {
		console.log(`🚀 Server listening on port ${port}`);
	});
};

start().catch((err) => {
	console.error('Failed to start server', err);
	process.exit(1);
});
