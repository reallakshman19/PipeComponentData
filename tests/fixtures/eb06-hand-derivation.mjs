// R03 owner correction: equations, derivation, substitutions and matched UI captures.
// Reference-only renderer; does not calculate or replace any achieved production field.
import {handShape} from '../../src/validation/professionalModalReferences.js';
const n=v=>Number.isFinite(v)?v.toPrecision(10):'Unavailable';
const eq=s=>'<div class="eq">'+s+'</div>';
const matrix=rows=>'<table class="matrix">'+rows.map(r=>'<tr>'+r.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</table>';
const table=(heads,rows)=>'<table><tr>'+heads.map(v=>'<th>'+v+'</th>').join('')+'</tr>'+rows.map(r=>'<tr>'+r.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</table>';
function analyticalShape(beta,family){
 const values=Array.from({length:101},(_,i)=>handShape(beta,i/100)),max=Math.max(...values.map(Math.abs));
 return '<svg class="hand-sketch" viewBox="0 0 340 130" role="img" aria-label="Independent analytical mode shape"><line x1="16" y1="65" x2="324" y2="65" stroke="#7b8792" stroke-dasharray="4 3"/><rect x="9" y="15" width="7" height="100" fill="#aab5bf"/><polyline fill="none" stroke="#006b75" stroke-width="2" points="'+values.map((v,i)=>(16+308*i/100)+','+(65-46*v/max)).join(' ')+'"/><text x="20" y="12" font-size="11">Analytical bending family '+family+'; x/L = 0–1</text></svg>';
}
export function modalHandSections(b,evidence){
 const h=b.hand,p=b.input,L=p.L/1000,le=L/b.n,EI=h.EI*1e-6,scale=Math.sqrt(EI/h.mu),fscale=scale/(2*Math.PI*L*L);
 const section=eq('d = D − 2t = '+p.D+' − 2('+p.t+') = '+n(h.d)+' mm')+eq('A = ∫₀²π ∫ᵣᵢʳᵒ r dr dθ = π(D² − d²)/4')+eq('= π('+p.D+'² − '+h.d+'²)/4 = '+n(h.A)+' mm²')+eq('I = ∫₀²π ∫ᵣᵢʳᵒ r³ sin²θ dr dθ = π(D⁴ − d⁴)/64')+eq('= π('+p.D+'⁴ − '+h.d+'⁴)/64 = '+n(h.I)+' mm⁴')+eq('EI = '+p.E+' × '+n(h.I)+' = '+n(h.EI)+' N·mm²')+eq('J = 2I = '+n(h.J)+' mm⁴; Z = I/(D/2) = '+n(h.I/(p.D/2))+' mm³');
 const mass=eq('μ = ρA = '+p.rho+' × '+n(h.A)+' × 10⁻⁶ = '+n(h.mu)+' kg/m')+eq('mₚ = μL = '+n(h.mu)+' × '+L+' = '+n(h.mass)+' kg')+eq('m = mₚ + mₜ = '+n(h.mass)+' + '+p.tipKg+' = '+n(h.totalMass)+' kg')+eq('r = mₜ/mₚ = '+n(h.ratio))+eq('EI = '+n(EI)+' N·m²');
 const bc=eq('EI ∂⁴w/∂x⁴ + μ ∂²w/∂t² = 0')+eq('w = φ(x)eⁱωᵗ ⇒ EIφ⁗ − μω²φ = 0; k⁴ = μω²/EI; β = kL')+eq('φ = a cosh(kx) + b sinh(kx) + c cos(kx) + d sin(kx)')+eq('φ(0) = φ′(0) = 0 ⇒ c = −a, d = −b')+eq('φ = C[cosh(kx) − cos(kx)] + D[sinh(kx) − sin(kx)]')+eq('EIφ″(L) = 0; EIφ‴(L) + mₜω²φ(L) = 0')+eq('mₜω²/(EI k³) = rβ; r = '+n(h.ratio));
 const determinant='<p>Let cₕ = coshβ, sₕ = sinhβ, c = cosβ, s = sinβ.</p>'+matrix([['cₕ+c','sₕ+s'],['sₕ−s+rβ(cₕ−c)','cₕ+c+rβ(sₕ−s)']])+eq('det = (cₕ+c)² − (sₕ+s)(sₕ−s) + rβ[(cₕ+c)(sₕ−s) − (sₕ+s)(cₕ−c)]')+eq('= 2[1+cₕc+rβ(csₕ−scₕ)] = 0')+eq('<b>1 + cosβ coshβ + rβ(cosβ sinhβ − sinβ coshβ) = 0</b>')+'<p>Isolate and bisect each sign-changing root. With r = '+n(h.ratio)+':</p>'+table(['Family','β root'],h.roots.map((v,i)=>[i+1,n(v)]));
 const frequencies=eq('ω = (β²/L²)√(EI/μ); f = ω/(2π)')+eq('√(EI/μ) = √('+n(EI)+' / '+n(h.mu)+') = '+n(scale)+' m²/s')+eq('f = '+n(fscale)+' × β² Hz')+h.roots.map((v,i)=>eq('f'+(i+1)+' = '+n(fscale)+' × ('+n(v)+')² = <b>'+n(h.frequencies[i])+' Hz</b>')).join('')+table(['Family','Hand Hz','Actual pair Hz','Max error %'],evidence.rows.map(x=>[x.family,n(x.expectedHz),x.actualHz.map(n).join(' / '),n(100*Math.max(...(x.relativeErrors??[NaN])))]));
 const fe=eq('ξ = x/ℓ; qₑ = [w₁, θ₁, w₂, θ₂]ᵀ')+eq('N = [1−3ξ²+2ξ³, ℓ(ξ−2ξ²+ξ³), 3ξ²−2ξ³, ℓ(−ξ²+ξ³)]')+eq('U = ½∫EI(w″)²dx ⇒ Kₑ = ∫EI(N″)ᵀN″dx = (EI/ℓ³) ×')+matrix([[12,'6ℓ',-12,'6ℓ'],['6ℓ','4ℓ²','−6ℓ','2ℓ²'],[-12,'−6ℓ',12,'−6ℓ'],['6ℓ','2ℓ²','−6ℓ','4ℓ²']])+eq('T = ½∫μẇ²dx ⇒ Mₑ = ∫μNᵀNdx = (μℓ/420) ×')+matrix([[156,'22ℓ',54,'−13ℓ'],['22ℓ','4ℓ²','13ℓ','−3ℓ²'],[54,'13ℓ',156,'−22ℓ'],['−13ℓ','−3ℓ²','−22ℓ','4ℓ²']])+eq('ℓ = '+L+'/'+b.n+' = '+n(le)+' m; K₁₁ = 12EI/ℓ³ = '+n(12*EI/le**3)+' N/m; M₁₁ = 156μℓ/420 = '+n(156*h.mu*le/420)+' kg')+'<p class="small">Independent element coefficients; actual reduced matrix entries are not exposed by this UI capture.</p>';
 const assembly=eq('K = Σ AₑᵀKₑAₑ; M = Σ AₑᵀMₑAₑ; M* = M + mₜeₜeₜᵀ')+eq('Kᵣ = RᵀKR; Mᵣ = RᵀM*R; Kᵣq = λMᵣq')+eq('λ = ω²; λᵣ = qᵀKᵣq / qᵀMᵣq; f = √λ/(2π)')+eq('Residual = ‖Kᵣq−λMᵣq‖ / max(‖Kᵣq‖, |λ|‖Mᵣq‖, 10⁻³⁰)')+table(['Family','Hand λ (s⁻²)','Actual pair λ (s⁻²)','Max residual'],evidence.rows.map(x=>[x.family,n((2*Math.PI*x.expectedHz)**2),x.actualHz.map(v=>n((2*Math.PI*v)**2)).join(' / '),n(Math.max(...(x.residuals??[NaN])))]))+'<p class="small">Actual pair λ in this table is calculated from exported actual frequency; achieved λ and quadratic forms are in the application capture at right.</p>';
 const shape=eq('σ = (coshβ + cosβ)/(sinhβ + sinβ)')+eq('Φ(ξ) = cosh(βξ) − cos(βξ) − σ[sinh(βξ) − sin(βξ)]')+eq('Φ̂(ξ) = Φ(ξ)/max |Φ|; arbitrary sign and orientation')+eq('Subspace score = min(‖Vᵀuᵧ‖², ‖Vᵀu_z‖²)')+table(['Family','Actual subspace score'],evidence.rows.map(x=>[x.family,n(x.subspaceMAC)]));
 const sketch='<svg class="hand-sketch" viewBox="0 0 340 112"><rect x="14" y="9" width="12" height="72" fill="#aab5bf"/><line x1="26" y1="42" x2="312" y2="42" stroke="#006b75" stroke-width="5"/><path d="M26 68V94M312 68V94M26 83H312" stroke="#172e44" fill="none"/><text x="168" y="78" text-anchor="middle" font-size="12">L = '+p.L+' mm</text><text x="29" y="16" font-size="11">N0 fixed</text><text x="312" y="16" font-size="11" text-anchor="end">Tip free; '+p.tipKg+' kg</text></svg>';
 const input=table(['Input','Hand basis'],[['OD / wall',p.D+' / '+p.t+' mm'],['E / density',p.E+' MPa / '+p.rho+' kg/m³'],['Mesh',b.n+' equal elements'],['Length per element',n(p.L/b.n)+' mm'],['Fluid / insulation / gravity','Zero'],['Tip mass / rotary inertia',p.tipKg+' kg / zero']]);
 return [
 ['01. Engineering model',sketch+input,['geometry']],
 ['02. Coordinates and dimensions',eq('xᵢ = iL/n; yᵢ = zᵢ = 0, i = 0…'+b.n)+input,['route','tip-input']],
 ['03. Material input',eq('E = '+p.E+' MPa; ν = 0.3; G = E/[2(1+ν)] = '+n(p.E/2.6)+' MPa')+input,['material']],
 ['04. Boundary conditions',eq('N0: uₓ=uᵧ=u_z=θₓ=θᵧ=θ_z=0')+eq('Free tip: all six DOFs free; mₜ = '+p.tipKg+' kg; rotary inertia = 0'),['support']],
 ['05. Solver input and scope',bc,['modal-settings']],
 ['06. Annular section derivation',section,['calc-section']],
 ['07. Mass derivation',mass,['calc-physical-mass',...(p.tipKg>0?['tip-mass']:[])]],
 ['08. Boundary determinant and roots',determinant,['calc-modal-basis']],
 ['09. Element stiffness and mass derivation',fe,['calc-modal-eigen']],
 ['10. Assembly and achieved eigenproblem',assembly,['calc-modal-eigen']],
 ['11. Frequency substitution and comparison',frequencies,['calc-modal-eigen',...evidence.rows.flatMap(x=>(x.modeIds??[]).map(id=>'frequency-row-'+id))]],
 ['12. Mode shape formulation and correlation',shape,['frame-modal-shape']],
 ...evidence.rows.flatMap(x=>(x.modeIds??[]).map(id=>['13. Analytical vs actual modal geometry — family '+x.family,shape+analyticalShape(h.roots[x.family-1],x.family)+'<p class="small">Independent normalized scalar shape; actual plot may have arbitrary sign and transverse orientation. Browser checks actual plotted endpoints separately.</p>',['mode-'+id]]))
 ];
}
