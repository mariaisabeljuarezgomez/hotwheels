const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
if(process.env.RAILWAY_PROJECT_ID)throw Error('Use npm start on Railway. This command is for a private local preview.');
const directory=path.join(__dirname,'../.runtime');fs.mkdirSync(directory,{recursive:true});
const accessFile=path.join(directory,'local-admin-access.md');const port=56567,base='http://127.0.0.1:'+port;
let code=fs.existsSync(accessFile)?fs.readFileSync(accessFile,'utf8').match(/#setup=([a-f0-9]{64})/)?.[1]:null;
if(!code){code=crypto.randomBytes(32).toString('hex');fs.writeFileSync(accessFile,`# Private local owner setup\n\n[Create the local owner account](${base}/admin#setup=${code})\n\nChoose your own username and a password of at least 12 characters. Save the recovery code shown after setup. The link works only before the first account exists.\n\nAfterwards, sign in at ${base}/admin. This account and its edits belong to this computer's local preview, separate from the public Railway store. Keep this file private.\n\nStart the preview with npm run preview from the project folder.\n`,{mode:0o600});}
process.env.NODE_ENV='development';process.env.DATA_DIR=directory;process.env.ADMIN_SETUP_HASH=crypto.createHash('sha256').update(code).digest('hex');
const app=require('../server');
const server=app.listen(port,'127.0.0.1',()=>{console.log('Tim’s local garage: '+base);console.log('Private first-owner instructions: '+accessFile);});
server.on('error',err=>{console.error(err.code==='EADDRINUSE'?'The preview port is already in use. If this garage is already running, open '+base+'. Otherwise close the conflicting preview first.':err.message);process.exitCode=1;});
