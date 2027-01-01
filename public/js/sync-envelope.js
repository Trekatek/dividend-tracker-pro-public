const MAX_BYTES=15_000_000;
function validEnvelope(x){return !!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')==='ciphertext,iv,salt,version'&&x.version===1&&typeof x.salt==='string'&&/^[A-Za-z0-9+/]{22}==$/.test(x.salt)&&typeof x.iv==='string'&&/^[A-Za-z0-9+/]{16}$/.test(x.iv)&&typeof x.ciphertext==='string'&&x.ciphertext.length>=24&&x.ciphertext.length<=MAX_BYTES&&x.ciphertext.length%4===0&&/^[A-Za-z0-9+/]+={0,2}$/.test(x.ciphertext)}
export {validEnvelope,MAX_BYTES};
