const packet = [
  ['foreword', '夜间校读', '在河岸抄录台听见第一班渡船。'],
  ['map', '旧图层', '档案员在图右下角写下「潮位」。'],
  ['museum', '器物编号', '灯塔旁的紫铜罗盘被记作甲字七号。'],
  ['meter', '换算记录', '测量所把刻度改成十厘米一格。'],
  ['boat', '渡口回访', '早船在石阶外停留片刻。'],
  ['translation', '异文记录', 'The shore log covers the eastern pier.'],
  ['margin', '附页', '简报的留白预备给核样批语。'],
  ['check', '终校', '所有题注由第二组读者复查。']
];

const batches = [
  '整理时仍保留原来的字距。段末留出的空白用于放置现场记录。',
  '本站合成样稿供印行前核对。街道、时间和标记均为虚构资料。',
  '编组把重复题名抄回索引，并在小节末保留折页说明。',
  '中文、かな、한글与 Latin 放在同一段做校样。纸边不得盖住文字。',
  '青线所示范围仅供版面练习。抄件须以正式核样为准。',
  '末页预留两处复查空白。测量值用来比对相邻小节的排版。',
  '此处记录现场叙述。校对组可以重读本页并按行核对。',
  '两版文字可能只有一字出入。抄录员把当天定稿移到右侧。',
  '连写的标号采用清晰版式。留白不计入题注的占行。'
];

function shortText(index, lead) {
  if (index === 0) {
    return '春潮抵达旧桥。候鸟停在旧桥东边。\n第二行有青灯和纸船。\n' + lead;
  }
  return lead + '\n' + batches[index % batches.length];
}

function extendedText(index, lead) {
  const paragraphs = [shortText(index, lead)];
  for (let line = 1; line <= 42; line += 1) {
    const lines = batches.slice(0, 4).map((_, offset) => batches[(line + index + offset) % batches.length]);
    const label = String(line).padStart(2, '0');
    paragraphs.push('第' + label + '则。' + lines.join(''));
  }
  return paragraphs.join('\n');
}

export const examples = [
  { id: 'short', label: '河岸短稿', title: '河岸抄录手记', extended: false },
  { id: 'long', label: '长卷校本', title: '河岸抄录长卷', extended: true }
];

export function loadExample(id) {
  const example = examples.find((entry) => entry.id === id) || examples[0];
  const entries = example.extended ? packet : packet.slice(0, 3);
  return {
    id: example.id,
    title: example.title,
    sections: entries.map(([key, title, lead], index) => ({
      id: key,
      title,
      revision: 0,
      text: example.extended ? extendedText(index, lead) : shortText(index, lead)
    }))
  };
}
