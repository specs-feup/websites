function build_related_tools_code() {
  // script.js should expose TOOL
  let $current_tool = TOOL;

  $toolsCode = `<div class="section" id="menu-section-related-tools">
                    <h3>Related Tools:</h3>
					<li class="with-link"><a href="https://www.npmjs.com/package/@specs-feup/lara" target="_blank">LARA</a></li>`;

  if ($current_tool != "kadabra") {
    $toolsCode =
      $toolsCode +
      '<li class="with-link"><a href="http://specs.fe.up.pt/tools/kadabra/" target="_blank">Kadabra <em>(Java)</em></a></li>';
  }

  /*  
  if ($current_tool != "matisse") {
    $toolsCode =
      $toolsCode +
      '<li class="with-link"><a href="http://specs.fe.up.pt/tools/matisse/" target="_blank">MATISSE <em>(MATLAB)</em></a></li>';
  }
*/

  if ($current_tool != "clava") {
    $toolsCode =
      $toolsCode +
      '<li class="with-link"><a href="http://specs.fe.up.pt/tools/clava/" target="_blank">Clava <em>(C/C++)</em></a></li>';
  }
  /*
  if ($current_tool != "jackdaw") {
    $toolsCode =
      $toolsCode +
      '<li class="with-link"><a href="http://specs.fe.up.pt/tools/jackdaw/" target="_blank">Jackdaw <em>(JavaScript)</em></a></li>';
  }
*/

  if ($current_tool != "metafor") {
    $toolsCode =
      $toolsCode +
      '<li class="with-link"><a href="http://specs.fe.up.pt/tools/metafor/" target="_blank">Metafor <em>(Fortran)</em></a></li>';
  }

  if ($current_tool != "alpakka") {
    $toolsCode =
      $toolsCode +
      '<li class="with-link"><a href="http://specs.fe.up.pt/tools/alpakka/" target="_blank">Alpakka <em>(Android)</em></a></li>';
  }

  $toolsCode = $toolsCode + "</div>";

  $toolsCode =
    $toolsCode +
    '<a href="https://specs.fe.up.pt" class="aux-link"><img src="https://specs.fe.up.pt/img/SPeCS-logo.png" alt="SPeCS" /></a>';
  $toolsCode =
    $toolsCode +
    '<a href="https://www.up.pt/feup/en/" class="aux-link"><img src="feup-logo.png" alt="FEUP" /></a>';
  $toolsCode =
    $toolsCode +
    '<a href="https://www.inesctec.pt/en" class="aux-link"><img src="https://specs.fe.up.pt/tools/common/INESCTEC.png" alt="FEUP" /></a>';
    
  return $toolsCode;
}

// Set div contents
document.querySelector("#menu-section-related-tools").innerHTML =
  build_related_tools_code();
