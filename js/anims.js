const DURACION_CARGA=2000;
const NUM_REBANADAS=8;
const pizza=document.getElementById("pizza");
let rebanadas=[];
for(let i=0;i<NUM_REBANADAS;i++){
const imagen=document.createElement("img");
imagen.src="img/Logos/pizza1.png";
imagen.classList.add("rebanada");
imagen.alt="";
imagen.style.transform=`rotate(${i*(360/NUM_REBANADAS)}deg)`;
pizza.appendChild(imagen);
rebanadas.push(imagen);
}
const INTERVALO=DURACION_CARGA/NUM_REBANADAS;
let actual=0;
rebanadas[actual].classList.add("off");
const animacion=setInterval(()=>{
rebanadas[actual].classList.remove("off");
actual=(actual+1)%NUM_REBANADAS;
rebanadas[actual].classList.add("off");
},INTERVALO);
setTimeout(()=>{
clearInterval(animacion);
document.getElementById("loader").classList.add("hide");
document.getElementById("contenido").classList.add("show");
},DURACION_CARGA);
