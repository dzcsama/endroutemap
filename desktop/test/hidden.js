var hidden = require("../lib/hidden");
var failed = 0;

function check(name, ok) {
  if (ok) return;
  failed += 1;
  console.error("FAIL " + name);
}

var dog = hidden.show("猎犬");
check("片段直接出数量", dog.indexOf("猎犬病原") >= 0 && dog.indexOf("可能有隐藏: 16 起") >= 0);
check("普通和紧急基础", dog.indexOf("没有隐藏: 普通 15; 紧急 14") >= 0);
check("缺字也能出", hidden.show("猎病原").indexOf("16 起") >= 0);
check("连续基础", hidden.show("灌水贤者").indexOf("可能有隐藏: 19 起") >= 0 && hidden.show("灌水贤者").indexOf("普通 16-18") >= 0);
check("中间空档也算隐藏", hidden.show("虫虫").indexOf("66-70, 72-76, 78-82, 84 起") >= 0);
check("两档之间算隐藏", hidden.show("诞生礼").indexOf("28-30, 32 起") >= 0);
check("险路恶敌不刷新", hidden.show("永无安宁").indexOf("不会随机刷新") >= 0);
check("没有这张图", hidden.show("不存在的图").indexOf("没有这张图") >= 0);
check("多张不猜", hidden.show("远").indexOf("对上多张") >= 0 && hidden.search("远").length > 1);
check("空名称不查询", hidden.show("") === "");

if (failed) {
  console.error(failed + " failed");
  process.exit(1);
}
console.log("ok");
