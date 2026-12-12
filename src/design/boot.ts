export const key = "colaminar.appearance.v1";

// Apply before paint, including on a refresh with a manual mode override.
export const boot = `try{
const value=JSON.parse(localStorage.getItem("${key}")||"{}"), data=document.documentElement.dataset;
data.mode=value.mode||"System";data.theme=value.theme||"Aurora";
data.still=!!value.still;data.solid=!!value.solid;
}catch{}`;
