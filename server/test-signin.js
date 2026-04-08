const http = require('http');

const data = JSON.stringify({
    username: 'admin',
    password: '123456'
});

const options = {
    hostname: 'localhost',
    port: 5000,
    path: '/api/signin',
    method: 'POST',
    headers: {
        'Content-Type': 'application/json',
        'Content-Length': data.length
    }
};

const req = http.request(options, (res) => {
    let body = '';
    res.on('data', (chunk) => body += chunk);
    res.on('end', () => {
        console.log('--- SIGNIN RESPONSE ---');
        console.log(body);
        console.log('-----------------------');
    });
});

req.on('error', (e) => {
    console.error(`Problem with request: ${e.message}`);
});

req.write(data);
req.end();
