/* Bản iPhone (web app): thay cho phần C# của bản PC / Android.
   Dữ liệu nằm trong IndexedDB của máy, không gửi đi đâu.
   Định dạng giống file sao lưu bản Android: {"coll":[["id","{json}"],...],...} */
{
const COLLS=['dev','cust','tk','debt','led','sims','parts','out','ctv'];
const root=document.documentElement;
const isIOS=/iPhone|iPad|iPod/.test(navigator.userAgent);
const installed=navigator.standalone===true||matchMedia('(display-mode: standalone)').matches;
root.classList.add('android','web');/* 'android' ẩn nút mở thư mục */

/* ---------- lưu trữ ---------- */
let mem={},last=null;/* mem: bản sao trong bộ nhớ, để nút sao lưu mở được bảng Chia sẻ ngay khi bấm */
let dbp;
const open=()=>dbp||(dbp=new Promise((res,rej)=>{const r=indexedDB.open('phongtao',1);
r.onupgradeneeded=()=>r.result.createObjectStore('kv');
r.onsuccess=()=>{r.result.onclose=()=>{dbp=null};res(r.result)};
r.onerror=()=>{dbp=null;rej(r.error)}}));
/* fn chạy trong 1 giao dịch: hoặc ghi trọn vẹn, hoặc không ghi gì */
const tx=async(mode,fn)=>{const db=await open();return new Promise((res,rej)=>{let out;const t=db.transaction('kv',mode);
t.oncomplete=()=>res(out);t.onabort=()=>rej(t.error||new Error('Không ghi được dữ liệu'));
fn(t.objectStore('kv'),v=>{out=v})})};
const read=k=>tx('readonly',(s,ret)=>{const r=s.get(k);r.onsuccess=()=>ret(r.result)});

const apply=(doc,ch)=>{for(const k in ch){const list=doc[k]||(doc[k]=[]),at=new Map(list.map((r,i)=>[r[0],i]));
for(const u of ch[k].up||[]){const d=JSON.stringify(u.data);if(at.has(u.id))list[at.get(u.id)][1]=d;else{at.set(u.id,list.length);list.push([u.id,d])}}
const del=new Set(ch[k].del||[]);if(del.size)doc[k]=list.filter(r=>!del.has(r[0]))}return doc};

const pad=n=>String(n).padStart(2,'0');
const stamp=()=>{const d=new Date();return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`};

/* Đưa file ra ngoài: bảng Chia sẻ của iPhone (Lưu vào Tệp, Zalo, AirDrop…); máy khác thì tải về */
const give=async(name,type,text)=>{const f=new File([text],name,{type});
if(isIOS&&navigator.canShare&&navigator.canShare({files:[f]})){try{await navigator.share({files:[f]});return name}catch(e){if(e.name==='AbortError')return null;throw e}}
const a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);return name};

const cmds={
async load(){mem=await read('db')||{};last=await read('last')||null;
const o={};for(const k in mem)if(mem[k].length)o[k]=mem[k].map(r=>JSON.parse(r[1]));
if(!Object.keys(o).length)welcome();return o},
async save(ch){mem=await tx('readwrite',(s,ret)=>{const r=s.get('db');r.onsuccess=()=>{const d=apply(r.result||{},ch);s.put(d,'db');ret(d)}});return true},
async info(){return {dir:isIOS?'trong iPhone này':'trong trình duyệt này',last}},
async backupTo(){const n=await give(`PhongTao-saoluu-${stamp()}.json`,'application/json',JSON.stringify(mem));
if(n){last=new Date().toLocaleString('vi-VN',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});await tx('readwrite',s=>s.put(last,'last'))}return n},
saveText:a=>give(a.name,'text/plain','\ufeff'+a.text)
};
window.PTWeb=(cmd,args)=>cmds[cmd]?cmds[cmd](args):Promise.resolve(null);

/* ---------- nhập file dữ liệu ---------- */
const parse=text=>{let o;try{o=JSON.parse(text.replace(/^\ufeff/,''))}catch(e){throw new Error('File này không phải file dữ liệu Phong Táo')}
const bad=()=>{throw new Error('File này không phải file dữ liệu Phong Táo')};
if(!o||typeof o!=='object'||Array.isArray(o))bad();
const doc={};let n=0;for(const k in o){if(!COLLS.includes(k)||!Array.isArray(o[k]))bad();
doc[k]=o[k].map(r=>{if(!Array.isArray(r)||typeof r[0]!=='string'||typeof r[1]!=='string')bad();try{JSON.parse(r[1])}catch(e){bad()}n++;return [r[0],r[1]]})}
if(!n)throw new Error('File không có dữ liệu nào');return doc};
const count=(d,k)=>(d[k]||[]).length;
const brief=d=>`${count(d,'dev')} máy, ${count(d,'sims')} SIM, ${count(d,'tk')} phiếu sửa, ${count(d,'led')} khoản thu/chi`;
const pick=()=>{const i=document.createElement('input');i.type='file';i.style.display='none';document.body.append(i);
i.onchange=async()=>{const f=i.files[0];i.remove();if(!f)return;
try{const doc=parse(await f.text()),has=COLLS.some(k=>count(mem,k));
panel(`<h2>Nhập dữ liệu?</h2><p>File có: <b>${brief(doc)}</b>.</p>${has?`<p class="w">Dữ liệu đang có trong máy này (${brief(mem)}) sẽ bị thay thế hoàn toàn.</p>`:''}`,[
[has?'Thay thế bằng file này':'Nhập vào máy',async()=>{await tx('readwrite',s=>{const r=s.get('db');r.onsuccess=()=>{if(r.result)s.put(r.result,'truoc-nhap');s.put(doc,'db')}});location.hash='#tong-quan';location.reload()}],
['Hủy',()=>has?close():welcome()]])}
catch(e){panel(`<h2>Không nhập được</h2><p id="pt-err"></p>`,[['Đóng',()=>COLLS.some(k=>count(mem,k))?close():welcome()]]);document.getElementById('pt-err').textContent=e.message}};
i.click()};

/* ---------- bảng thông báo ---------- */
const close=()=>{const p=document.getElementById('pt-panel');if(p)p.remove()};
const panel=(html,btns)=>{close();const p=document.createElement('div');p.id='pt-panel';p.innerHTML=`<div role="dialog" aria-modal="true">${html}</div>`;
btns.forEach(([t,f],i)=>{const b=document.createElement('button');b.type='button';b.className='btn'+(i?'':' pri');b.textContent=t;
b.onclick=async()=>{try{await f()}catch(e){panel('<h2>Có lỗi</h2><p id="pt-err"></p>',[['Đóng',close]]);document.getElementById('pt-err').textContent=e.message}};p.firstChild.append(b)});
document.body.append(p)};
const welcome=()=>panel('<h2>Phong Táo</h2><p>Máy này chưa có dữ liệu. Chọn file dữ liệu (.json) đã lưu trong app Tệp để đưa sổ sách vào.</p>',[['Chọn file dữ liệu',pick],['Bắt đầu sổ trống',close]]);

/* Safari và app ngoài Màn hình chính lưu dữ liệu tách nhau, nên trên iPhone chỉ cho dùng khi đã cài */
if(isIOS&&!installed){const show=()=>panel('<h2>Cài Phong Táo vào iPhone</h2><ol><li>Bấm nút <b>Chia sẻ</b> của Safari (ô vuông có mũi tên lên; nếu không thấy thì bấm dấu <b>···</b> trước).</li><li>Chọn <b>Thêm vào MH chính</b> (Add to Home Screen).</li><li>Nếu có mục <b>Mở dưới dạng ứng dụng web</b> thì để bật, rồi bấm <b>Thêm</b>.</li><li>Mở app từ biểu tượng <b>Phong Táo</b> trên màn hình chính.</li></ol><p>Phải mở bằng Safari. Nếu đang xem trong Zalo thì chép địa chỉ rồi dán vào Safari.</p>',[]);
cmds.load=async()=>{show();return {}};cmds.save=async()=>true}
else if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{});

/* nút trong menu */
const foot=document.querySelector('.foot');
if(foot){foot.querySelector('[data-act=bk]').textContent='Sao lưu ra file…';
const b=document.createElement('button');b.type='button';b.className='fb';b.textContent='Nhập dữ liệu từ file…';b.onclick=()=>{document.body.classList.remove('nav');pick()};foot.append(b)}

/* chạy không cần mạng */
if('serviceWorker' in navigator)addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
}
