/* ASCII animals behind the Contact section.
   Engine: js/vendor/ascii-animals.js (DesignerStephen1/ascii-animals, MIT).
   It pauses itself off-screen and draws one still frame under reduced motion. */
(function () {
  var cv = document.getElementById("animalsCv"), btn = document.getElementById("critterBtn");
  if (!cv || !window.AsciiAnimals) return;
  var A = window.AsciiAnimals, keys = A.ANIMAL_KEYS || Object.keys(A.ANIMALS);
  var theme = function () { return document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark"; };
  var pick = "koi";
  try { var saved = localStorage.getItem("animal"); if (keys.indexOf(saved) >= 0) pick = saved; } catch (e) {}
  var engine = new A.AnimalEngine(cv, { animal: pick, theme: theme() });
  window.addEventListener("themechange", function () { engine.setTheme(theme()); });
  if (!btn) return;
  function label() { btn.textContent = "Visitors: " + pick + " ↻"; }
  label(); btn.hidden = false;
  btn.addEventListener("click", function () {
    pick = keys[(keys.indexOf(pick) + 1) % keys.length];
    engine.setAnimal(pick);
    try { localStorage.setItem("animal", pick); } catch (e) {}
    label();
  });
})();
