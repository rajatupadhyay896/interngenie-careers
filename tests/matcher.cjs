const fs=require("fs"),assert=require("assert"),objs={},document={body:{append(){}},createElement:()=>({}),getElementById:id=>objs[id]??={}},sessionStorage={getItem:()=>null},location={hash:''},localStorage={getItem:()=>null,setItem:()=>{}}
const script=fs.readFileSync("public/index.html","utf8").split("<script>")[1].split("render();restore()")[0]
eval(script+fs.readFileSync('tests/spec.txt','utf8'))
