import type { SealConfig, SealShape, SealTemplate, TextConfig } from "@/types/seal";
import { formatSealDate } from "@/utils/date";
import { sealFonts } from "../utils/fontUtils";

const catalogs = {
  ja: {
    company: "青葉株式会社", names: ["佐藤", "鈴木", "高橋", "田中"],
    departments: ["総務部", "経理部", "営業部"],
    squares: ["青葉株式会社之印", "青葉書房", "営業部印", "山田太郎"],
    statuses: ["確認済", "受付済", "処理済", "領収済", "検収済", "至急", "社外秘", "入金済", "照合済", "極秘", "原本", "写し", "回覧", "要返信", "親展", "再提出"],
    inspection: "検",
  },
  ko: {
    company: "한빛주식회사", names: ["김민수", "이서연", "박지훈", "최유진"],
    departments: ["총무팀", "회계팀", "영업팀"],
    squares: ["김민수인", "한빛상사", "대표이사", "인사팀", "한빛재단\n직인", "한빛교육\n원장인"],
    statuses: ["결재", "접수", "검토완료", "승인", "반려", "재검토", "대외비", "지급완료", "확인", "긴급", "처리완료", "사본", "원본대조필"],
    inspection: "검수",
  },
};

export function officeTemplates(language: keyof typeof catalogs, today = new Date()): SealTemplate[] {
  const ja = language === "ja";
  const catalog = catalogs[language];
  const ink = "#cf3029";
  const { serif, sans } = sealFonts[language];
  const blue = "#1f4e8c";
  const black = "#242424";
  const date = [today.getFullYear(), today.getMonth() + 1, today.getDate()].map(n => String(n).padStart(2, "0")).join(".");
  const result: SealTemplate[] = [];
  function text(fontSize: number, layout: TextConfig["layout"] = "line", fontFamily = sans, extra: Partial<TextConfig> = {}): TextConfig {
    return { layout, fontFamily, fontSize, offsetY: 0, ...extra };
  }
  function add(type: SealShape, name: string, mainText: string, mainTextConfig: TextConfig, options: Partial<SealConfig> = {}) {
    const config: SealConfig = {
      width: 320, height: 320, color: ink, borderColor: options.color ?? ink, borderWidth: 6,
      centerIcon: "none", centerIconSize: 50, mainText, mainTextConfig,
      subText: "", subTextConfig: text(40), codeConfig: text(26), dateConfig: text(28), ...options,
    };
    result.push({ type, name, config, id: (ja ? 1000 : 2000) + result.length,
      createdAt: today.toISOString(), updatedAt: today.toISOString() });
  }
  for (const name of catalog.names) {
    add(
      "circle",
      name,
      name,
      text(ja ? 108 : 78, "column", serif, { bold: true }),
      ja
        ? { borderWidth: 7, physicalWidthMm: 10.5, physicalHeightMm: 10.5, regionVariant: "JP" }
        : { borderWidth: 7, physicalWidthMm: 15, physicalHeightMm: 15, regionVariant: "KR" },
    );
  }
  if (ja) {
    add("circle", "日付印", "総務部", text(46, "line", sans, { bold: true }), { date, dateConfig: text(36, "line", sans, { bold: true }), subText: "佐藤",
      subTextConfig: text(46, "line", sans, { bold: true }), dateBand: true, dividers: true,
      dynamicDateFormat: "YYYY.MM.DD", autoTodayDate: true, physicalWidthMm: 18, physicalHeightMm: 18, regionVariant: "JP" });
    for (const status of ["承認済", "承認", "確認", "済"]) add("circle", status, status, text(status.length === 1 ? 120 : 68, "line", sans, { bold: true }));
    for (const phrase of ["請求書在中", "見積書在中", "納品書在中"]) {
      add("rectangle", "在中印 · " + phrase, phrase, text(48, "column", sans, { bold: true }), { width: 110, height: 320, color: blue });
    }
    for (const phrase of ["簡易書留", "折曲厳禁", "取扱注意", "借方合計", "貸倒引当金", "PAID", "SAMPLE"]) {
      const english = /^[A-Z]+$/.test(phrase);
      const account = ["借方合計", "貸倒引当金"].includes(phrase);
      add("rectangle", phrase, phrase, text(46, "line", english ? "Arial" : account ? serif : sans, { bold: true }),
        { height: 110, borderWidth: account ? 3 : 6, color: english ? blue : account ? black : ink });
    }
  } else {
    add("oval", "성명인 · 정하늘", "정하늘", text(74, "column", serif, { bold: true }), {
      width: 170, height: 320, physicalWidthMm: 10.5, physicalHeightMm: 19.8, regionVariant: "KR",
    });
    add("circle", "결재인 · 이수진", "이수진", text(42, "line", serif, { bold: true }), {
      width: 160, height: 160, borderWidth: 5, physicalWidthMm: 12, physicalHeightMm: 12, regionVariant: "KR",
    });
    for (const [name, company] of [
      ["사용인감", "한빛주식회사"], ["회사 직인 (이중 원형)", "주식회사 새봄"],
    ] as const) {
      add("circle", name, company, text(36, "upperArc", serif, { bold: true, wordSpacing: 26 }), {
        subText: "대표이사", subTextConfig: text(50, "grid", serif, { bold: true }),
        innerRing: true, borderWidth: 7, physicalWidthMm: 18, physicalHeightMm: 18, regionVariant: "KR",
      });
    }
    add("rectangle", "사업자명판", "한빛상사", text(40, "line", sans, { bold: true }), {
      height: 182, color: blue,
      subText: "대표 김민수", subTextConfig: text(28, "line", sans),
      code: "사업자등록번호 123-81-00000", codeConfig: text(20, "line", sans),
      physicalWidthMm: 58, physicalHeightMm: 33, regionVariant: "KR",
    });
    add("rectangle", "주소인", "한빛상사 총무팀", text(34, "line", sans, { bold: true }), {
      height: 182, color: black,
      subText: "서울특별시 강남구 테헤란로 123", subTextConfig: text(22, "line", sans),
      physicalWidthMm: 58, physicalHeightMm: 33, regionVariant: "KR",
    });
    for (const [title, detail, color] of [["접수", "문서번호 001", ink], ["발송", "총무팀", blue]]) {
      add("rectangle", title + "인", title, text(40, "line", sans, { bold: true }), {
        height: 182, subText: date, subTextConfig: text(30, "line", sans, { bold: true }),
        code: detail, color, physicalWidthMm: 48, physicalHeightMm: 27.3, regionVariant: "KR",
      });
    }
  }
  for (const department of catalog.departments) {
    add("oval", catalog.company + " · " + department, catalog.company, text(34, "upperArc", sans, { bold: true, inset: 10 }), {
      width: 400, height: 220, subText: department, subTextConfig: text(52, "line", sans, { bold: true }),
      code: ja ? "印" : "인", codeConfig: text(26, "lowerArc", sans, { bold: true, inset: 8 }),
      physicalWidthMm: 40, physicalHeightMm: 22, regionVariant: ja ? "JP" : "KR",
    });
  }
  for (const title of catalog.squares) {
    const hasNewline = title.includes("\n");
    const displayName = title.replace(/\n/g, "");
    add(
      "square",
      displayName,
      title,
      text(hasNewline ? 64 : 76, hasNewline ? "line" : ja ? "vertical" : "grid", serif, { bold: true, lineSpacing: 12 }),
      ja
        ? { physicalWidthMm: 21, physicalHeightMm: 21, regionVariant: "JP" }
        : { physicalWidthMm: 21, physicalHeightMm: 21, regionVariant: "KR" },
    );
  }
  for (const status of catalog.statuses) {
    const isWide = status.length > 3;
    add("rectangle", status, status, text(48, "line", sans, { bold: true }), {
      height: isWide ? 108 : 140,
      borderWidth: status === "至急" ? 10 : 5,
      ...(ja
        ? {}
        : {
            physicalWidthMm: isWide ? 48 : 40,
            physicalHeightMm: isWide ? 16.2 : 17.5,
            regionVariant: "KR" as const,
          }),
    });
  }
  add("circle", catalog.company + " · " + catalog.statuses[1], catalog.company, text(30, "line", sans, { bold: true }), {
    subText: catalog.statuses[1],
    subTextConfig: text(58, "line", sans, { bold: true }),
    ...(ja ? {} : { physicalWidthMm: 24, physicalHeightMm: 24, regionVariant: "KR" as const }),
  });
  add("triangle", catalog.inspection, catalog.inspection, text(74, "line", sans, { bold: true }), {
    height: 278,
    ...(ja ? {} : { physicalWidthMm: 30, physicalHeightMm: 26.1, regionVariant: "KR" as const }),
  });

  const sealScriptText = (fontSize: number, layout: TextConfig["layout"] = "vertical"): TextConfig =>
    ({ layout, fontFamily: "EBAS", fontSize, offsetY: 0, wordSpacing: 0, lineSpacing: 0 });
  const vermilion = "#cf3029";
  if (ja) {
    add("circle", "丸印・篆書（朱文）", "鈴木", sealScriptText(82, "vertical"), { width: 240, height: 240, borderWidth: 6, color: vermilion, carvingStyle: "yang", distressed: true, physicalWidthMm: 12, physicalHeightMm: 12, regionVariant: "JP" });
    add("circle", "丸印・篆書（古印風）", "高橋", sealScriptText(82, "vertical"), { width: 240, height: 240, borderWidth: 6, color: vermilion, carvingStyle: "yang", distressed: true, physicalWidthMm: 12, physicalHeightMm: 12, regionVariant: "JP" });
    add("square", "角印・篆書", "青葉株式会社之印", sealScriptText(68, "vertical"), { color: vermilion, borderWidth: 6, carvingStyle: "yang", frameStyle: "single", distressed: true, physicalWidthMm: 21, physicalHeightMm: 21, regionVariant: "JP" });
    add("square", "白文角印", "朝日商事之印", sealScriptText(74, "vertical"), { color: vermilion, borderWidth: 5, carvingStyle: "yin", frameStyle: "outerBorder", distressed: true, physicalWidthMm: 21, physicalHeightMm: 21, regionVariant: "JP" });
    add("square", "落款印・白文", "和敬清寂", sealScriptText(80, "vertical"), { color: vermilion, borderWidth: 5, carvingStyle: "yin", frameStyle: "grid", distressed: true, physicalWidthMm: 18, physicalHeightMm: 18, regionVariant: "JP" });
    add("square", "雅号印・朱文", "雅印", sealScriptText(84, "vertical"), { color: vermilion, borderWidth: 6, carvingStyle: "yang", frameStyle: "outerBorder", distressed: true, physicalWidthMm: 18, physicalHeightMm: 18, regionVariant: "JP" });
    add("rectangle", "引首印", "風月", sealScriptText(82, "column"), { width: 154, height: 320, borderWidth: 5, color: vermilion, carvingStyle: "yin", frameStyle: "outerBorder", distressed: true, physicalWidthMm: 12, physicalHeightMm: 24, regionVariant: "JP" });
    add("circle", "和暦日付印（令和）", "経理部", text(46, "line", sans, { bold: true }), {
      date: formatSealDate("R.M.D", today),
      dateConfig: text(34, "line", sans, { bold: true }),
      subText: "鈴木",
      subTextConfig: text(46, "line", sans, { bold: true }),
      dateBand: true,
      dividers: true,
      dynamicDateFormat: "R.M.D",
      autoTodayDate: true,
      physicalWidthMm: 18,
      physicalHeightMm: 18,
      regionVariant: "JP",
    });
    // 高頻度業種別スタンプ（物流・図書・建築・調剤）
    add("rectangle", "調剤済（日付・薬剤師）", "調剤済", text(38, "line", serif, { bold: true }), {
      width: 490, height: 280, color: blue, date, dateConfig: text(36, "line", "Arial", { color: ink, bold: true }),
      subText: "薬剤師：________", subTextConfig: text(28, "line", serif, { bold: true }),
      dateBand: true, dividers: true, dynamicDateFormat: "YYYY.MM.DD", autoTodayDate: true, physicalWidthMm: 45, physicalHeightMm: 26, regionVariant: "JP",
    });
    add("rectangle", "蔵書印（青葉文庫）", "青葉文庫蔵書", sealScriptText(50, "column"), {
      width: 170, height: 360, borderWidth: 6, color: vermilion, carvingStyle: "yang", frameStyle: "outerBorder", distressed: true, physicalWidthMm: 15, physicalHeightMm: 32, regionVariant: "JP",
    });
    add("rectangle", "払出図書（除籍）", "払出図書", text(46, "line", sans, { bold: true }), {
      width: 380, height: 140, color: black, physicalWidthMm: 38, physicalHeightMm: 14, regionVariant: "JP",
    });
    add("rectangle", "承認図", "承認図", text(48, "line", sans, { bold: true }), {
      width: 340, height: 140, color: blue, physicalWidthMm: 34, physicalHeightMm: 14, regionVariant: "JP",
    });
    // 追加：日本市場の高頻度実務・ブルーオーシャンテンプレート（1056〜）
    add("circle", "日付印（西暦2桁・シャチハタ風）", "確認", text(46, "line", sans, { bold: true }), {
      date: formatSealDate("YY.MM.DD", today),
      dateConfig: text(36, "line", sans, { bold: true }),
      subText: "佐藤",
      subTextConfig: text(46, "line", sans, { bold: true }),
      dateBand: true,
      dividers: true,
      dynamicDateFormat: "YY.MM.DD",
      autoTodayDate: true,
      physicalWidthMm: 18,
      physicalHeightMm: 18,
      regionVariant: "JP",
    });
    add("circle", "日付印（2行部署・R8形式・30mm）", "営業企画\n推進部", text(34, "line", sans, { bold: true, lineSpacing: 4 }), {
      date: formatSealDate("R8.M.D", today),
      dateConfig: text(34, "line", sans, { bold: true }),
      subText: "高橋",
      subTextConfig: text(44, "line", sans, { bold: true }),
      dateBand: true,
      dividers: true,
      dynamicDateFormat: "R8.M.D",
      autoTodayDate: true,
      physicalWidthMm: 30,
      physicalHeightMm: 30,
      regionVariant: "JP",
    });
    add("circle", "代理印（データ印・代）", "営業部（代）", text(38, "line", sans, { bold: true }), {
      date: formatSealDate("R8.M.D", today),
      dateConfig: text(34, "line", sans, { bold: true }),
      subText: "田中",
      subTextConfig: text(44, "line", sans, { bold: true }),
      dateBand: true,
      dividers: true,
      dynamicDateFormat: "R8.M.D",
      autoTodayDate: true,
      physicalWidthMm: 21,
      physicalHeightMm: 21,
      regionVariant: "JP",
    });
    for (const label of ["検収", "受領", "領収済"] as const) {
      add("circle", `${label}印（日付入り）`, label, text(46, "line", sans, { bold: true }), {
        date: formatSealDate("R.M.D", today),
        dateConfig: text(34, "line", sans, { bold: true }),
        subText: "経理部",
        subTextConfig: text(40, "line", sans, { bold: true }),
        dateBand: true,
        dividers: true,
        dynamicDateFormat: "R.M.D",
        autoTodayDate: true,
        physicalWidthMm: 24,
        physicalHeightMm: 24,
        regionVariant: "JP",
      });
    }
    add("rectangle", "横判・住所印（インボイス登録番号対応）", "〒100-0001 東京都千代田区千代田1-1-1\n青葉株式会社\nTEL 03-1234-5678 / FAX 03-1234-5679\n登録番号：T1234567890123", text(24, "line", serif, { bold: true, align: "left", lineSpacing: 8 }), {
      width: 600,
      height: 240,
      borderWidth: 4,
      color: black,
      physicalWidthMm: 60,
      physicalHeightMm: 24,
      regionVariant: "JP",
    });
    add("square", "会社角印（長社名・24mm二重枠）", "株式会社青葉デジタルソリューションズ之印", text(52, "vertical", serif, { bold: true, lineSpacing: 6 }), {
      width: 340,
      height: 340,
      borderWidth: 7,
      frameStyle: "outerBorder",
      distressed: true,
      distressedIntensity: 35,
      physicalWidthMm: 24,
      physicalHeightMm: 24,
      regionVariant: "JP",
    });
    add("circle", "会社丸印（二重丸・社内確認用）", "青葉株式会社", text(34, "upperArc", serif, { bold: true, wordSpacing: 14, inset: 12 }), {
      subText: "社印",
      subTextConfig: text(56, "vertical", serif, { bold: true }),
      code: "社内確認用",
      codeConfig: text(22, "lowerArc", serif, { bold: true, inset: 12 }),
      innerRing: true,
      borderWidth: 8,
      physicalWidthMm: 18,
      physicalHeightMm: 18,
      regionVariant: "JP",
    });
    add("circle", "姓名2列認印（佐藤健）", "佐藤健一", text(82, "vertical", serif, { bold: true }), {
      borderWidth: 7,
      physicalWidthMm: 12,
      physicalHeightMm: 12,
      regionVariant: "JP",
    });
    add("oval", "小判型訂正印（6mm）", "佐藤", text(72, "column", serif, { bold: true }), {
      width: 140,
      height: 260,
      borderWidth: 6,
      physicalWidthMm: 6,
      physicalHeightMm: 10,
      regionVariant: "JP",
    });
    add("rectangle", "社内回覧枠（4名・稟議印鑑欄）", "社内回覧・確認欄", text(24, "line", sans, { bold: true }), {
      width: 340,
      height: 440,
      borderWidth: 5,
      color: black,
      tableRows: [
        { label: "社長", value: "" },
        { label: "部長", value: "" },
        { label: "課長", value: "" },
        { label: "担当", value: "" },
      ],
      physicalWidthMm: 34,
      physicalHeightMm: 44,
      regionVariant: "JP",
    });
    for (const phrase of ["領収書在中", "注文書在中", "履歴書在中", "契約書在中"]) {
      add("rectangle", "在中印 · " + phrase, phrase, text(48, "column", sans, { bold: true }), {
        width: 110,
        height: 320,
        color: blue,
        physicalWidthMm: 11,
        physicalHeightMm: 32,
        regionVariant: "JP",
      });
    }
    for (const [label, color] of [
      ["控", blue],
      ["再発行", ink],
      ["コピー厳禁", ink],
      ["支払済", blue],
    ] as const) {
      add("rectangle", label, label, text(46, "line", sans, { bold: true }), {
        height: label.length > 3 ? 110 : 140,
        borderWidth: 6,
        color,
        physicalWidthMm: 32,
        physicalHeightMm: label.length > 3 ? 11 : 14,
        regionVariant: "JP",
      });
    }
    add("rectangle", "連番スタンプ（No.0001 自動加算）", "受付番号", text(28, "line", sans, { bold: true }), {
      width: 360,
      height: 150,
      color: blue,
      code: "No.0001",
      codeConfig: text(38, "line", "Arial", { bold: true, color: ink }),
      serialPrefix: "No.",
      serialNumber: 1,
      serialDigits: 4,
      autoIncrementSerial: true,
      physicalWidthMm: 36,
      physicalHeightMm: 15,
      regionVariant: "JP",
    });
    add("circle", "カタカナ認印（スミス）", "スミス", text(84, "column", sans, { bold: true }), {
      borderWidth: 7,
      physicalWidthMm: 12,
      physicalHeightMm: 12,
      regionVariant: "JP",
    });
    add("circle", "カタカナ長名前認印（アレキサンダー）", "アレキサンダー", text(64, "vertical", sans, { bold: true }), {
      borderWidth: 7,
      physicalWidthMm: 13.5,
      physicalHeightMm: 13.5,
      regionVariant: "JP",
    });
    add("circle", "先生ご褒美スタンプ · はなまる", "はなまる", text(52, "line", sealFonts.ja.maru, { bold: true }), {
      date: formatSealDate("R.M.D", today),
      dateConfig: text(30, "line", sealFonts.ja.maru, { bold: true }),
      subText: "佐藤先生",
      subTextConfig: text(36, "line", sealFonts.ja.maru, { bold: true }),
      doubleOuterRing: true,
      dateBand: true,
      dividers: true,
      dynamicDateFormat: "R.M.D",
      autoTodayDate: true,
      color: "#e53935",
      borderWidth: 8,
      physicalWidthMm: 24,
      physicalHeightMm: 24,
      regionVariant: "JP",
    });
    add("circle", "先生ご褒美スタンプ · みました", "みました", text(52, "line", sealFonts.ja.maru, { bold: true }), {
      date: formatSealDate("R.M.D", today),
      dateConfig: text(30, "line", sealFonts.ja.maru, { bold: true }),
      subText: "担任",
      subTextConfig: text(38, "line", sealFonts.ja.maru, { bold: true }),
      dateBand: true,
      dividers: true,
      dynamicDateFormat: "R.M.D",
      autoTodayDate: true,
      color: "#cf3029",
      borderWidth: 7,
      physicalWidthMm: 21,
      physicalHeightMm: 21,
      regionVariant: "JP",
    });
    add("circle", "先生ご褒美スタンプ · たいへんよくできました", "たいへん\nよくできました", text(34, "line", sealFonts.ja.maru, { bold: true, lineSpacing: 8 }), {
      doubleOuterRing: true,
      color: "#e53935",
      borderWidth: 8,
      physicalWidthMm: 28,
      physicalHeightMm: 28,
      regionVariant: "JP",
    });
    add("circle", "先生ご褒美スタンプ · 合格", "合格", text(96, "line", sealFonts.ja.maru, { bold: true }), {
      doubleOuterRing: true,
      color: "#e53935",
      borderWidth: 9,
      physicalWidthMm: 24,
      physicalHeightMm: 24,
      regionVariant: "JP",
    });
  } else {
    add("circle", "전서 성명인", "金敏秀印", sealScriptText(70, "vertical"), { width: 240, height: 240, borderWidth: 6, color: vermilion, carvingStyle: "yang", distressed: true, physicalWidthMm: 15, physicalHeightMm: 15, regionVariant: "KR" });
    add("square", "전서 음각인", "李瑞妍印", sealScriptText(82, "vertical"), { color: vermilion, borderWidth: 5, carvingStyle: "yin", frameStyle: "outerBorder", distressed: true, physicalWidthMm: 18, physicalHeightMm: 18, regionVariant: "KR" });
    add("square", "전서 직인", "代表理事之印", sealScriptText(78, "vertical"), { color: vermilion, borderWidth: 6, carvingStyle: "yang", frameStyle: "outerBorder", distressed: true, physicalWidthMm: 21, physicalHeightMm: 21, regionVariant: "KR" });
    add("square", "낙관 음각", "清風明月", sealScriptText(82, "vertical"), { color: vermilion, borderWidth: 5, carvingStyle: "yin", frameStyle: "grid", distressed: true, physicalWidthMm: 18, physicalHeightMm: 18, regionVariant: "KR" });
    add("rectangle", "두인", "墨香", sealScriptText(82, "column"), { width: 154, height: 320, borderWidth: 5, color: vermilion, carvingStyle: "yin", frameStyle: "outerBorder", distressed: true, physicalWidthMm: 12, physicalHeightMm: 25, regionVariant: "KR" });
    // 업종별 고빈도 도장 (물류·조제·도서·건축)
    add("rectangle", "입고검수 (물류)", "입고검수", text(38, "line", sans, { bold: true }), {
      width: 490, height: 280, color: blue, date, dateConfig: text(36, "line", "Arial", { color: ink, bold: true }),
      subText: "담당: ________", subTextConfig: text(28, "line", sans, { bold: true }),
      dateBand: true, dividers: true, dynamicDateFormat: "YYYY.MM.DD", autoTodayDate: true,
      physicalWidthMm: 49, physicalHeightMm: 28, regionVariant: "KR",
    });
    add("rectangle", "조제필 (약국)", "조제필", text(38, "line", sans, { bold: true }), {
      width: 490, height: 280, color: blue, date, dateConfig: text(36, "line", "Arial", { color: ink, bold: true }),
      subText: "조제약사: ________", subTextConfig: text(28, "line", sans, { bold: true }),
      dateBand: true, dividers: true, dynamicDateFormat: "YYYY.MM.DD", autoTodayDate: true,
      physicalWidthMm: 49, physicalHeightMm: 28, regionVariant: "KR",
    });
    add("rectangle", "장서인 (한빛문고)", "한빛문고장서", text(48, "column", serif, { bold: true }), {
      width: 170, height: 360, borderWidth: 6, color: vermilion, carvingStyle: "yang", frameStyle: "outerBorder", distressed: true,
      physicalWidthMm: 15, physicalHeightMm: 31.8, regionVariant: "KR",
    });
    add("rectangle", "제적·폐기인", "제적 · 폐기", text(44, "line", sans, { bold: true }), {
      width: 380, height: 140, color: black, physicalWidthMm: 38, physicalHeightMm: 14, regionVariant: "KR",
    });
    add("rectangle", "준공도면", "준공도면", text(46, "line", sans, { bold: true }), {
      width: 360, height: 140, color: ink, physicalWidthMm: 36, physicalHeightMm: 14, regionVariant: "KR",
    });
  }

  return result;
}

export function englishTemplates(today = new Date()): SealTemplate[] {
  const red = "#cf3029";
  const navy = "#173d8f";
  const blue = "#235598";
  const green = "#1b7a43";
  const black = "#242424";
  const todayStr = formatSealDate("MMM DD YYYY", today);
  const todayIso = formatSealDate("YYYY-MM-DD", today);
  const todayUk = formatSealDate("DD MMM YYYY", today);
  const text = (
    fontSize: number,
    layout: TextConfig["layout"] = "line",
    fontFamily = "Arial",
    extra: Partial<TextConfig> = {},
  ): TextConfig => ({
    layout,
    fontFamily,
    fontSize,
    offsetY: 0,
    wordSpacing: 1,
    ...extra,
  });

  const items: Array<{ nameKey?: string; name: string; type: SealShape; config: SealConfig }> = [
    {
      nameKey: "dynamicApproved",
      name: "APPROVED · Dynamic Date (2\"×1\")",
      type: "rectangle",
      config: {
        width: 510, height: 250, borderWidth: 8, color: green, borderColor: green,
        mainText: "APPROVED", date: todayStr, subText: "BY: J. SMITH",
        mainTextConfig: text(38, "line", "Arial", { bold: true }),
        dateConfig: text(34, "line", "Arial", { color: green, bold: true }),
        subTextConfig: text(24, "line", "Arial", { bold: true }),
        codeConfig: text(18),
        centerIcon: "none", centerIconSize: 48,
        dateBand: true, dividers: true,
        physicalWidthMm: 51, physicalHeightMm: 25,
        dynamicDateFormat: "MMM DD YYYY", regionVariant: "US",
        serialPrefix: "NO. ", serialNumber: 1, serialDigits: 4,
      },
    },
    {
      nameKey: "aecReview",
      name: "AEC Drawing Review (3\"×2\")",
      type: "rectangle",
      config: {
        width: 608, height: 408, borderWidth: 7, color: navy, borderColor: navy,
        mainText: "SHOP DRAWING / SUBMITTAL REVIEW", subText: "ARCHITECTURAL / ENGINEERING REVIEW",
        mainTextConfig: text(24, "line", "Arial", { bold: true }),
        subTextConfig: text(14, "line", "Arial"),
        codeConfig: text(16), dateConfig: text(18, "line", "Arial", { color: red, bold: true }),
        centerIcon: "none", centerIconSize: 48,
        tableRows: [
          {
            label: "ACTION",
            value: "APPROVED",
            options: ["APPROVED", "APPROVED AS NOTED", "REVISE & RESUBMIT", "REJECTED"],
          },
          { label: "REV. / SHEET", value: "REV 02 · A-101" },
          { label: "REVIEWED BY", value: "{approver}" },
          { label: "DATE", value: todayStr },
          { label: "COMMENTS", value: "PROCEED TO FABRICATION" },
        ],
        disclaimerText:
          "Review is for general conformance with design intent only. Contractor remains responsible for field dimensions, means, methods, and coordination.",
        physicalWidthMm: 76, physicalHeightMm: 51,
        dynamicDateFormat: "MMM DD YYYY", autoUpdateDateOnStamp: true, regionVariant: "US",
      },
    },
    {
      nameKey: "apInvoiceCoding",
      name: "AP Invoice Coding (2.5\"×1.5\")",
      type: "rectangle",
      config: {
        width: 576, height: 342, borderWidth: 7, color: navy, borderColor: navy,
        mainText: "AP INVOICE CODING", subText: "",
        mainTextConfig: text(26, "line", "Arial", { bold: true }),
        subTextConfig: text(16), codeConfig: text(16),
        dateConfig: text(18, "line", "Arial", { color: navy, bold: true }),
        centerIcon: "none", centerIconSize: 48,
        tableRows: [
          { label: "GL CODE", value: "6210-00" },
          { label: "COST CENTER", value: "OPS-104" },
          { label: "PO #", value: "PO-2026-0842" },
          { label: "APPROVED BY", value: "A. TAYLOR" },
          { label: "DATE PAID", value: todayStr },
        ],
        physicalWidthMm: 64, physicalHeightMm: 38,
        dynamicDateFormat: "MMM DD YYYY", regionVariant: "US",
      },
    },
    {
      nameKey: "dynamicReceived",
      name: "RECEIVED · Two-Tone Date (2\"×1\")",
      type: "rectangle",
      config: {
        width: 510, height: 250, borderWidth: 8, color: navy, borderColor: navy,
        mainText: "RECEIVED", date: todayStr, subText: "ACME CORP · ACCOUNTS",
        mainTextConfig: text(36, "line", "Arial", { bold: true }),
        dateConfig: text(34, "line", "Arial", { color: red, bold: true }),
        subTextConfig: text(22, "line", "Arial"),
        codeConfig: text(18),
        centerIcon: "none", centerIconSize: 48,
        dateBand: true, dividers: true,
        physicalWidthMm: 51, physicalHeightMm: 25,
        dynamicDateFormat: "MMM DD YYYY", regionVariant: "US",
        serialPrefix: "NO. ", serialNumber: 1, serialDigits: 4,
      },
    },
    {
      nameKey: "dynamicPaid",
      name: "PAID · Date & Ref (2\"×1\")",
      type: "rectangle",
      config: {
        width: 510, height: 250, borderWidth: 8, color: green, borderColor: green,
        mainText: "PAID", date: todayStr, subText: "REF / CHECK #: 4092",
        mainTextConfig: text(38, "line", "Arial", { bold: true }),
        dateConfig: text(32, "line", "Arial", { color: green, bold: true }),
        subTextConfig: text(22, "line", "Arial"),
        codeConfig: text(18),
        centerIcon: "none", centerIconSize: 48,
        dateBand: true, dividers: true,
        physicalWidthMm: 51, physicalHeightMm: 25,
        dynamicDateFormat: "MMM DD YYYY", regionVariant: "US",
        serialPrefix: "NO. ", serialNumber: 1, serialDigits: 4,
      },
    },
    {
      nameKey: "receivedSignature",
      name: "Received + Sign Line (1.5\"×1.25\")",
      type: "rectangle",
      config: {
        width: 380, height: 320, borderWidth: 7, color: navy, borderColor: navy,
        mainText: "RECEIVED", date: todayStr, subText: "BY: ____________",
        mainTextConfig: text(36, "line", "Arial", { bold: true }),
        dateConfig: text(32, "line", "Arial", { color: red, bold: true }),
        subTextConfig: text(26, "line", "Arial", { bold: true }),
        codeConfig: text(18),
        centerIcon: "none", centerIconSize: 48,
        dateBand: true, dividers: true,
        physicalWidthMm: 38, physicalHeightMm: 32,
        dynamicDateFormat: "MMM DD YYYY", regionVariant: "US",
      },
    },
    {
      nameKey: "returnAddress",
      name: "Company Address Block (2.5\"×1\")",
      type: "rectangle",
      config: {
        width: 576, height: 225, borderWidth: 6, color: black, borderColor: black,
        mainText: "ACME HOLDINGS INC.\n350 FIFTH AVE, SUITE 4200\nNEW YORK, NY 10118\naccounts@acme-example.com",
        subText: "",
        mainTextConfig: text(24, "line", "Arial", { bold: true, align: "left", lineSpacing: 6 }),
        subTextConfig: text(20), codeConfig: text(18), dateConfig: text(18),
        centerIcon: "none", centerIconSize: 48,
        physicalWidthMm: 64, physicalHeightMm: 25, regionVariant: "US",
      },
    },
    {
      nameKey: "commonSealAu",
      name: "Australian Common Seal · ACN",
      type: "circle",
      config: {
        width: 400, height: 400, borderWidth: 10, color: navy, borderColor: navy,
        mainText: "ACME HOLDINGS PTY LTD", subText: "COMMON SEAL", code: "ACN 123 456 789",
        mainTextConfig: text(24, "upperArc"), subTextConfig: text(24, "line", "Arial", { bold: true }),
        codeConfig: text(22, "lowerArc"), dateConfig: text(18),
        centerIcon: "none", centerIconSize: 48, innerRing: true,
        physicalWidthMm: 42, physicalHeightMm: 42, regionVariant: "AU",
      },
    },
    {
      nameKey: "companySealUk",
      name: "UK Company Seal · CRN",
      type: "circle",
      config: {
        width: 400, height: 400, borderWidth: 10, color: navy, borderColor: navy,
        mainText: "ACME HOLDINGS LTD", subText: "COMPANY SEAL", code: "CRN 12345678",
        mainTextConfig: text(25, "upperArc"), subTextConfig: text(24, "line", "Arial", { bold: true }),
        codeConfig: text(22, "lowerArc"), dateConfig: text(18),
        centerIcon: "none", centerIconSize: 48, innerRing: true,
        physicalWidthMm: 42, physicalHeightMm: 42, regionVariant: "UK",
      },
    },
    {
      nameKey: "companyWithCode",
      name: "US Corporate Seal · Delaware",
      type: "circle",
      config: {
        width: 400, height: 400, borderWidth: 9, color: navy, borderColor: navy,
        mainText: "ACME GLOBAL TECH INC.", subText: "CORPORATE SEAL\nDELAWARE", code: "INCORPORATED 2026",
        mainTextConfig: text(23, "upperArc", "Arial", { bold: true, inset: 12 }),
        subTextConfig: text(22, "line", "Arial", { bold: true, lineSpacing: 6 }),
        codeConfig: text(20, "lowerArc", "Arial", { bold: true, inset: 12 }),
        dateConfig: text(18), centerIcon: "none", centerIconSize: 48,
        doubleOuterRing: true, innerRing: true,
        physicalWidthMm: 42, physicalHeightMm: 42, regionVariant: "US",
      },
    },
    {
      nameKey: "contractWithCode",
      name: "Contract Verification Seal",
      type: "circle",
      config: {
        width: 400, height: 400, borderWidth: 9, color: navy, borderColor: navy,
        mainText: "ACME GLOBAL TECH INC.", subText: "CONTRACT\nVERIFIED", code: "NO. 2026-0188",
        mainTextConfig: text(23, "upperArc", "Arial", { bold: true, inset: 10 }),
        subTextConfig: text(24, "line", "Arial", { bold: true, lineSpacing: 6 }),
        codeConfig: text(20, "lowerArc", "Arial", { bold: true, inset: 10 }),
        dateConfig: text(18), centerIcon: "none", centerIconSize: 48,
        innerRing: true,
        physicalWidthMm: 42, physicalHeightMm: 42, regionVariant: "US",
      },
    },
    {
      nameKey: "company",
      name: "Corporate Seal · Classic",
      type: "circle",
      config: {
        width: 400, height: 400, borderWidth: 9, color: black, borderColor: black,
        mainText: "ACME HOLDINGS INC.", subText: "CORPORATE\nSEAL", code: "EST. 2026 · NEW YORK",
        mainTextConfig: text(24, "upperArc", "Arial", { bold: true, inset: 12 }),
        subTextConfig: text(25, "line", "Arial", { bold: true, lineSpacing: 6 }),
        codeConfig: text(20, "lowerArc", "Arial", { bold: true, inset: 12 }),
        dateConfig: text(18), centerIcon: "none", centerIconSize: 48,
        doubleOuterRing: true, innerRing: true,
        physicalWidthMm: 42, physicalHeightMm: 42, regionVariant: "US",
      },
    },
    {
      nameKey: "invoiceTaxId",
      name: "Invoice Seal · EIN",
      type: "oval",
      config: {
        width: 500, height: 300, borderWidth: 9, color: red, borderColor: red,
        mainText: "ACME GLOBAL CORP.", subText: "INVOICE", date: "EIN 91-8842010",
        mainTextConfig: text(28, "upperArc", "Arial", { bold: true }),
        subTextConfig: text(38, "line", "Arial", { bold: true }),
        codeConfig: text(20, "lowerArc", "Arial", { bold: true }),
        dateConfig: text(24, "line", "Arial", { bold: true }),
        centerIcon: "none", centerIconSize: 48,
        physicalWidthMm: 45, physicalHeightMm: 27, regionVariant: "US",
      },
    },
    {
      nameKey: "ovalCompany",
      name: "Oval Official Stamp",
      type: "oval",
      config: {
        width: 500, height: 300, borderWidth: 9, color: navy, borderColor: navy,
        mainText: "ACME GLOBAL CORP.", subText: "OFFICIAL", code: "VERIFIED",
        mainTextConfig: text(28, "upperArc", "Arial", { bold: true }),
        subTextConfig: text(38, "line", "Arial", { bold: true }),
        codeConfig: text(22, "lowerArc", "Arial", { bold: true }),
        dateConfig: text(18), centerIcon: "none", centerIconSize: 44,
        physicalWidthMm: 45, physicalHeightMm: 27, regionVariant: "US",
      },
    },
    {
      nameKey: "finance",
      name: "Finance Seal",
      type: "rectangle",
      config: {
        width: 360, height: 140, borderWidth: 6, color: blue, borderColor: blue,
        mainText: "FINANCE DEPT", subText: "AUTHORIZED",
        mainTextConfig: text(34, "line", "Arial", { bold: true }), subTextConfig: text(22, "line", "Arial", { bold: true }), codeConfig: text(18),
        dateConfig: text(18), centerIcon: "none", centerIconSize: 48,
        physicalWidthMm: 47, physicalHeightMm: 18,
      },
    },
    {
      nameKey: "nameSquare",
      name: "Monogram Initials Stamp",
      type: "square",
      config: {
        width: 320, height: 320, borderWidth: 6, color: navy, borderColor: navy,
        mainText: "A.C.", subText: "",
        mainTextConfig: text(108, "line", 'Georgia, "Times New Roman", serif', { bold: true }),
        subTextConfig: text(24), codeConfig: text(18),
        dateConfig: text(18), centerIcon: "none", centerIconSize: 48,
        frameStyle: "outerBorder",
        physicalWidthMm: 24, physicalHeightMm: 24, regionVariant: "US",
      },
    },
    {
      nameKey: "qualified",
      name: "QC Pass Stamp",
      type: "triangle",
      config: {
        width: 400, height: 346, borderWidth: 7, color: green, borderColor: green,
        mainText: "PASS", subText: "QC",
        mainTextConfig: text(50, "line", "Arial", { bold: true }),
        subTextConfig: text(30, "line", "Arial", { bold: true }), codeConfig: text(18),
        dateConfig: text(18), centerIcon: "none", centerIconSize: 48, dividers: true,
        physicalWidthMm: 35, physicalHeightMm: 30,
      },
    },
    {
      nameKey: "void",
      name: "VOID Stamp",
      type: "triangle",
      config: {
        width: 400, height: 346, borderWidth: 7, color: red, borderColor: red,
        mainText: "VOID", subText: "",
        mainTextConfig: text(58, "line", "Arial", { bold: true }), subTextConfig: text(24), codeConfig: text(18),
        dateConfig: text(18), centerIcon: "none", centerIconSize: 48, inverted: true,
        physicalWidthMm: 35, physicalHeightMm: 30,
      },
    },
    ...[
      { name: "CONFIDENTIAL", color: red },
      { name: "URGENT", color: red },
      { name: "DRAFT", color: black },
      { name: "SAMPLE", color: black },
      { name: "SURRENDERED", color: red },
      { name: "WITHDRAWN", color: black },
    ].map(({ name, color }) => ({
      nameKey: "",
      name,
      type: "rectangle" as SealShape,
      config: {
        width: 380, height: 140, borderWidth: 6, color, borderColor: color,
        mainText: name, subText: "",
        mainTextConfig: text(40, "line", "Arial", { bold: true }),
        subTextConfig: text(22), codeConfig: text(18), dateConfig: text(18),
        centerIcon: "none" as const, centerIconSize: 48,
        physicalWidthMm: 38, physicalHeightMm: 14,
      },
    })),
    {
      nameKey: "",
      name: "FOR DEPOSIT ONLY · Bank Endorsement",
      type: "rectangle" as SealShape,
      config: {
        width: 560, height: 220, borderWidth: 6, color: navy, borderColor: navy,
        mainText: "FOR DEPOSIT ONLY\nACME HOLDINGS INC.\nACCOUNT # 000-1234-5678",
        subText: "",
        mainTextConfig: text(26, "line", "Arial", { bold: true, lineSpacing: 8 }),
        subTextConfig: text(20), codeConfig: text(18), dateConfig: text(18),
        centerIcon: "none" as const, centerIconSize: 48,
        physicalWidthMm: 58, physicalHeightMm: 22, regionVariant: "US" as const,
      },
    },
    {
      nameKey: "",
      name: "ISSUED FOR CONSTRUCTION (IFC)",
      type: "rectangle" as SealShape,
      config: {
        width: 520, height: 180, borderWidth: 8, color: red, borderColor: red,
        mainText: "ISSUED FOR CONSTRUCTION", subText: "IFC · REV 01",
        mainTextConfig: text(34, "line", "Arial", { bold: true }),
        subTextConfig: text(24, "line", "Arial", { bold: true }),
        codeConfig: text(18), dateConfig: text(18),
        centerIcon: "none" as const, centerIconSize: 48,
        physicalWidthMm: 60, physicalHeightMm: 20, regionVariant: "US" as const,
      },
    },
    {
      nameKey: "",
      name: "WAREHOUSE RECEIVED · QC Check",
      type: "rectangle" as SealShape,
      config: {
        width: 600, height: 380, borderWidth: 7, color: navy, borderColor: navy,
        mainText: "WAREHOUSE RECEIVING", subText: "",
        mainTextConfig: text(26, "line", "Arial", { bold: true }),
        subTextConfig: text(16), codeConfig: text(16),
        dateConfig: text(18, "line", "Arial", { color: red, bold: true }),
        centerIcon: "none" as const, centerIconSize: 48,
        tableRows: [
          { label: "DATE RECEIVED", value: todayStr },
          { label: "QTY / CARTONS", value: "____ / ____" },
          { label: "CONDITION / TEMP", value: "[ ] INTACT  [ ] DAMAGED" },
          { label: "INSPECTED BY", value: "____________" },
        ],
        physicalWidthMm: 64, physicalHeightMm: 40,
        dynamicDateFormat: "MMM DD YYYY" as const, regionVariant: "US" as const,
      },
    },
    {
      nameKey: "",
      name: "EX LIBRIS · From the Library of",
      type: "rectangle" as SealShape,
      config: {
        width: 440, height: 260, borderWidth: 5, color: black, borderColor: black,
        mainText: "EX LIBRIS\nFROM THE LIBRARY OF\nALEXANDER CHEN",
        subText: "",
        mainTextConfig: text(26, "line", 'Georgia, "Times New Roman", serif', { bold: true, lineSpacing: 12 }),
        subTextConfig: text(20), codeConfig: text(18), dateConfig: text(18),
        centerIcon: "none" as const, centerIconSize: 48,
        frameStyle: "outerBorder" as const,
        physicalWidthMm: 45, physicalHeightMm: 27, regionVariant: "US" as const,
      },
    },
    // High-value industry & regional templates (Legal, ISO QC, Logistics, Trade, SG/IN/UAE)
    {
      nameKey: "",
      name: "EXHIBIT Sticker · Legal Auto-Increment",
      type: "rectangle" as SealShape,
      config: {
        width: 440, height: 220, borderWidth: 7, color: "#b45309", borderColor: "#b45309",
        mainText: "PLAINTIFF'S EXHIBIT", subText: "", code: "EXH-0001",
        mainTextConfig: text(26, "line", "Arial", { bold: true }),
        subTextConfig: text(18),
        codeConfig: text(42, "line", "Arial", { bold: true, color: black }),
        dateConfig: text(18),
        centerIcon: "none" as const, centerIconSize: 48,
        dividers: true,
        serialPrefix: "EXH-", serialNumber: 1, serialDigits: 4, autoIncrementSerial: true,
        physicalWidthMm: 44, physicalHeightMm: 22, regionVariant: "US" as const,
      },
    },
    {
      nameKey: "",
      name: "ISO 9001 · CONTROLLED COPY",
      type: "rectangle" as SealShape,
      config: {
        width: 560, height: 280, borderWidth: 8, color: red, borderColor: red,
        mainText: "CONTROLLED COPY", date: todayIso, subText: "DOC CTRL · DO NOT DUPLICATE",
        mainTextConfig: text(34, "line", "Arial", { bold: true }),
        dateConfig: text(28, "line", "Arial", { color: red, bold: true }),
        subTextConfig: text(20, "line", "Arial", { bold: true }),
        codeConfig: text(18),
        centerIcon: "none" as const, centerIconSize: 48,
        dateBand: true, dividers: true,
        dynamicDateFormat: "YYYY-MM-DD" as const, autoUpdateDateOnStamp: true,
        physicalWidthMm: 58, physicalHeightMm: 29, regionVariant: "US" as const,
      },
    },
    {
      nameKey: "",
      name: "ISO 9001 · OBSOLETE / SUPERSEDED",
      type: "rectangle" as SealShape,
      config: {
        width: 540, height: 240, borderWidth: 8, color: red, borderColor: red,
        mainText: "OBSOLETE", date: todayIso, subText: "SUPERSEDED · REFERENCE ONLY",
        mainTextConfig: text(42, "line", "Arial", { bold: true }),
        dateConfig: text(26, "line", "Arial", { color: black, bold: true }),
        subTextConfig: text(20, "line", "Arial", { bold: true }),
        codeConfig: text(18),
        centerIcon: "none" as const, centerIconSize: 48,
        dateBand: true, dividers: true,
        dynamicDateFormat: "YYYY-MM-DD" as const, autoUpdateDateOnStamp: true,
        physicalWidthMm: 54, physicalHeightMm: 24, regionVariant: "US" as const,
      },
    },
    {
      nameKey: "",
      name: "BOL / POD · Received & Damage Disclaimer",
      type: "rectangle" as SealShape,
      config: {
        width: 640, height: 340, borderWidth: 7, color: navy, borderColor: navy,
        mainText: "RECEIVED SUBJECT TO INSPECTION\nNO DAMAGE CLAIMS HONORED\nUNLESS NOTED AT TIME OF DELIVERY",
        date: todayStr,
        subText: "SIGN: ____________  PCS: ____",
        mainTextConfig: text(20, "line", "Arial", { bold: true, lineSpacing: 6 }),
        dateConfig: text(28, "line", "Arial", { color: red, bold: true }),
        subTextConfig: text(22, "line", "Arial", { bold: true }),
        codeConfig: text(18),
        centerIcon: "none" as const, centerIconSize: 48,
        dateBand: true, dividers: true,
        dynamicDateFormat: "MMM DD YYYY" as const, autoUpdateDateOnStamp: true,
        physicalWidthMm: 66, physicalHeightMm: 35, regionVariant: "US" as const,
      },
    },
    {
      nameKey: "",
      name: "CERTIFIED TRUE COPY · Legal / Admin",
      type: "rectangle" as SealShape,
      config: {
        width: 560, height: 320, borderWidth: 7, color: navy, borderColor: navy,
        mainText: "CERTIFIED TRUE COPY", subText: "",
        mainTextConfig: text(26, "line", "Arial", { bold: true }),
        subTextConfig: text(16), codeConfig: text(16),
        dateConfig: text(18, "line", "Arial", { color: navy, bold: true }),
        centerIcon: "none" as const, centerIconSize: 48,
        tableRows: [
          { label: "CERTIFIED BY", value: "{approver}" },
          { label: "DATE", value: todayUk },
          { label: "SIGNATURE", value: "____________" },
        ],
        dynamicDateFormat: "DD MMM YYYY" as const, autoUpdateDateOnStamp: true,
        physicalWidthMm: 58, physicalHeightMm: 33, regionVariant: "UK" as const,
      },
    },
    {
      nameKey: "",
      name: "Commercial Invoice · Cross-Border Trade",
      type: "rectangle" as SealShape,
      config: {
        width: 600, height: 240, borderWidth: 6, color: navy, borderColor: navy,
        mainText: "ACME GLOBAL TRADING CO., LTD.\nFOR AND ON BEHALF OF\nAUTHORIZED SIGNATURE(S)",
        subText: "",
        mainTextConfig: text(23, "line", "Arial", { bold: true, lineSpacing: 10 }),
        subTextConfig: text(18), codeConfig: text(18), dateConfig: text(18),
        centerIcon: "none" as const, centerIconSize: 48,
        signatureLine: true,
        physicalWidthMm: 62, physicalHeightMm: 25, regionVariant: "HK" as const,
      },
    },
    {
      nameKey: "",
      name: "Singapore Company Stamp · ACRA UEN",
      type: "circle" as SealShape,
      config: {
        width: 400, height: 400, borderWidth: 10, color: navy, borderColor: navy,
        mainText: "ACME ASIA PACIFIC PTE. LTD.", subText: "SINGAPORE", code: "UEN 202612345K",
        mainTextConfig: text(23, "upperArc", "Arial", { bold: true, inset: 12 }),
        subTextConfig: text(24, "line", "Arial", { bold: true }),
        codeConfig: text(21, "lowerArc", "Arial", { bold: true, inset: 12 }),
        dateConfig: text(18),
        centerIcon: "none" as const, centerIconSize: 48, innerRing: true,
        physicalWidthMm: 42, physicalHeightMm: 42, regionVariant: "UK" as const,
      },
    },
    {
      nameKey: "",
      name: "Indian Company Seal · GSTIN & Signatory",
      type: "circle" as SealShape,
      config: {
        width: 400, height: 400, borderWidth: 10, color: navy, borderColor: navy,
        mainText: "ACME INDIA SOLUTIONS PVT. LTD.", subText: "AUTHORISED\nSIGNATORY", code: "GSTIN 27AAACA1234A1Z5",
        mainTextConfig: text(22, "upperArc", "Arial", { bold: true, inset: 12 }),
        subTextConfig: text(21, "line", "Arial", { bold: true, lineSpacing: 6 }),
        codeConfig: text(19, "lowerArc", "Arial", { bold: true, inset: 12 }),
        dateConfig: text(18),
        centerIcon: "none" as const, centerIconSize: 48, innerRing: true,
        physicalWidthMm: 42, physicalHeightMm: 42, regionVariant: "UK" as const,
      },
    },
    {
      nameKey: "",
      name: "UAE / Dubai Company Stamp · TRN",
      type: "circle" as SealShape,
      config: {
        width: 400, height: 400, borderWidth: 10, color: navy, borderColor: navy,
        mainText: "ACME GULF TRADING L.L.C.", subText: "DUBAI, U.A.E.", code: "TRN 100123456789003",
        mainTextConfig: text(23, "upperArc", "Arial", { bold: true, inset: 12 }),
        subTextConfig: text(24, "line", "Arial", { bold: true }),
        codeConfig: text(19, "lowerArc", "Arial", { bold: true, inset: 12 }),
        dateConfig: text(18),
        centerIcon: "none" as const, centerIconSize: 48,
        doubleOuterRing: true, innerRing: true,
        physicalWidthMm: 42, physicalHeightMm: 42, regionVariant: "UK" as const,
      },
    },
    {
      nameKey: "",
      name: "PLAINTIFF'S EXHIBIT · Auto A→Z Sticker",
      type: "rectangle" as SealShape,
      config: {
        width: 460, height: 220, borderWidth: 8, color: navy, borderColor: navy,
        mainText: "PLAINTIFF'S EXHIBIT", subText: "CASE NO. 2026-CV-00412",
        code: "EXH-A",
        mainTextConfig: text(30, "line", "Arial", { bold: true }),
        subTextConfig: text(18, "line", "Arial"),
        codeConfig: text(40, "line", "Arial", { bold: true, color: red }),
        dateConfig: text(18),
        centerIcon: "none" as const, centerIconSize: 48,
        serialPrefix: "EXH-", serialNumber: 1, serialDigits: 1, serialMode: "alpha" as const,
        autoIncrementSerial: true,
        physicalWidthMm: 51, physicalHeightMm: 24, regionVariant: "US" as const,
      },
    },
    {
      nameKey: "",
      name: "CONFIDENTIAL · Attorneys' Eyes Only",
      type: "rectangle" as SealShape,
      config: {
        width: 580, height: 180, borderWidth: 8, color: red, borderColor: red,
        mainText: "CONFIDENTIAL", subText: "ATTORNEYS' EYES ONLY — SUBJECT TO PROTECTIVE ORDER",
        mainTextConfig: text(40, "line", "Arial", { bold: true }),
        subTextConfig: text(16, "line", "Arial", { bold: true }),
        codeConfig: text(16), dateConfig: text(16),
        centerIcon: "none" as const, centerIconSize: 48,
        physicalWidthMm: 64, physicalHeightMm: 20, regionVariant: "US" as const,
      },
    },
    {
      nameKey: "",
      name: "ISO 9001 UNCONTROLLED COPY (+7d Obsolete)",
      type: "rectangle" as SealShape,
      config: {
        width: 600, height: 340, borderWidth: 7, color: red, borderColor: red,
        mainText: "UNCONTROLLED COPY", subText: "ISO 9001 / AS9100 DOCUMENT CONTROL",
        mainTextConfig: text(28, "line", "Arial", { bold: true }),
        subTextConfig: text(15, "line", "Arial"),
        codeConfig: text(16), dateConfig: text(18, "line", "Arial", { color: red, bold: true }),
        centerIcon: "none" as const, centerIconSize: 48,
        tableRows: [
          { label: "STATUS", value: "UNCONTROLLED", options: ["CONTROLLED", "UNCONTROLLED", "OBSOLETE"] },
          { label: "PRINTED", value: "{date}" },
          { label: "OBSOLETE AFTER", value: "{date+7}" },
          { label: "ISSUED BY", value: "{approver}" },
        ],
        disclaimerText: "Verify latest revision in QMS master index prior to manufacturing or inspection use.",
        physicalWidthMm: 70, physicalHeightMm: 40,
        dynamicDateFormat: "YYYY-MM-DD" as const, autoUpdateDateOnStamp: true, regionVariant: "US" as const,
      },
    },
    {
      nameKey: "",
      name: "RELEASED FOR FABRICATION · QC",
      type: "rectangle" as SealShape,
      config: {
        width: 560, height: 220, borderWidth: 8, color: green, borderColor: green,
        mainText: "RELEASED FOR FABRICATION", date: todayIso, subText: "REV: 01 · QA: {approver}",
        mainTextConfig: text(28, "line", "Arial", { bold: true }),
        dateConfig: text(28, "line", "Arial", { color: green, bold: true }),
        subTextConfig: text(20, "line", "Arial", { bold: true }),
        codeConfig: text(18),
        centerIcon: "none" as const, centerIconSize: 48,
        dateBand: true, dividers: true,
        physicalWidthMm: 64, physicalHeightMm: 25,
        dynamicDateFormat: "YYYY-MM-DD" as const, autoUpdateDateOnStamp: true, regionVariant: "US" as const,
      },
    },
    {
      nameKey: "",
      name: "AP 3-WAY MATCHED · Goods Received",
      type: "rectangle" as SealShape,
      config: {
        width: 580, height: 340, borderWidth: 7, color: navy, borderColor: navy,
        mainText: "3-WAY MATCHED", subText: "ACCOUNTS PAYABLE / RECEIVING",
        mainTextConfig: text(28, "line", "Arial", { bold: true }),
        subTextConfig: text(15, "line", "Arial"),
        codeConfig: text(16), dateConfig: text(18, "line", "Arial", { color: navy, bold: true }),
        centerIcon: "none" as const, centerIconSize: 48,
        tableRows: [
          { label: "VERIFIED", value: "[✓] PO   [✓] RECEIPT   [✓] INVOICE" },
          { label: "PO #", value: "PO-2026-0001" },
          { label: "GL CODE", value: "5100-00" },
          { label: "APPROVED BY", value: "{approver}" },
          { label: "DATE", value: todayStr },
        ],
        physicalWidthMm: 64, physicalHeightMm: 38,
        dynamicDateFormat: "MMM DD YYYY" as const, autoUpdateDateOnStamp: true, regionVariant: "US" as const,
      },
    },
    {
      nameKey: "hkSignBarEn",
      name: "HK Authorized Signature Chop (64×24 mm · Blue)",
      type: "rectangle" as SealShape,
      config: {
        width: 640, height: 240, borderWidth: 6, color: "#123f8c", borderColor: "#123f8c",
        mainText: "For and on behalf of\nHARBOUR VIEW TRADING LIMITED",
        subText: "Authorized Signature(s)",
        mainTextConfig: text(22, "line", "Arial", { bold: true, lineSpacing: 8 }),
        subTextConfig: text(20, "line", "Arial"),
        codeConfig: text(18), dateConfig: text(18),
        centerIcon: "none" as const, centerIconSize: 48,
        signatureLine: true,
        physicalWidthMm: 64, physicalHeightMm: 24, regionVariant: "HK" as const,
      },
    },
    {
      nameKey: "hkSignBarBilingual",
      name: "HK Bilingual Signature Chop (64×24 mm · Purple)",
      type: "rectangle" as SealShape,
      config: {
        width: 640, height: 240, borderWidth: 6, color: "#5b21b6", borderColor: "#5b21b6",
        mainText: "For and on behalf of\nHARBOUR VIEW TRADING LIMITED\n海景貿易有限公司",
        subText: "Authorized Signature(s)",
        mainTextConfig: text(20, "line", sealFonts.zhTW.sans, { bold: true, lineSpacing: 5 }),
        subTextConfig: text(19, "line", "Arial"),
        codeConfig: text(18), dateConfig: text(18),
        centerIcon: "none" as const, centerIconSize: 48,
        signatureLine: true,
        physicalWidthMm: 64, physicalHeightMm: 24, regionVariant: "HK" as const,
      },
    },
    {
      nameKey: "hkRoundChopEn",
      name: "HK Round Company Chop (Ø 21 mm · Blue)",
      type: "circle" as SealShape,
      config: {
        width: 320, height: 320, borderWidth: 7, color: "#123f8c", borderColor: "#123f8c",
        doubleOuterRing: true, innerRing: true,
        mainText: "HARBOUR VIEW TRADING LIMITED",
        subText: "*",
        code: "海景貿易有限公司",
        mainTextConfig: text(19, "upperArc", "Arial", { inset: 14, wordSpacing: 3 }),
        subTextConfig: text(40, "line", "Arial"),
        codeConfig: text(22, "lowerArc", sealFonts.zhTW.sans, { inset: 14, wordSpacing: 8 }),
        dateConfig: text(18),
        centerIcon: "none" as const, centerIconSize: 48,
        physicalWidthMm: 21, physicalHeightMm: 21, regionVariant: "HK" as const,
      },
    },
    {
      nameKey: "hkOvalChopEn",
      name: "HK Oval Company Chop (45×30 mm · Blue)",
      type: "oval" as SealShape,
      config: {
        width: 450, height: 300, borderWidth: 7, color: "#123f8c", borderColor: "#123f8c",
        doubleOuterRing: true, innerRing: true,
        mainText: "HARBOUR VIEW TRADING LIMITED",
        subText: "BR NO. 65432108",
        code: "海景貿易有限公司",
        mainTextConfig: text(18, "upperArc", "Arial", { inset: 14, wordSpacing: 2, bold: true }),
        subTextConfig: text(18, "line", "Arial", { bold: true }),
        codeConfig: text(21, "lowerArc", sealFonts.zhTW.sans, { inset: 14, wordSpacing: 6, bold: true }),
        dateConfig: text(18),
        centerIcon: "none" as const, centerIconSize: 48,
        physicalWidthMm: 45, physicalHeightMm: 30, regionVariant: "HK" as const,
      },
    },
    {
      nameKey: "hkCertifiedTrueCopyEn",
      name: "HK Certified True Copy Stamp (60×34 mm)",
      type: "rectangle" as SealShape,
      config: {
        width: 600, height: 340, borderWidth: 6, color: "#123f8c", borderColor: "#123f8c",
        mainText: "CERTIFIED TRUE COPY",
        subText: "",
        mainTextConfig: text(24, "line", "Arial", { bold: true }),
        subTextConfig: text(16), codeConfig: text(16), dateConfig: text(18),
        centerIcon: "none" as const, centerIconSize: 48,
        tableRows: [
          { label: "DATE", value: "{date}" },
          { label: "SIGNED", value: "" },
          { label: "CAPACITY", value: "Director / Company Secretary" },
        ],
        dynamicDateFormat: "DD/MM/YYYY" as const,
        autoTodayDate: true,
        autoUpdateDateOnStamp: true,
        physicalWidthMm: 60, physicalHeightMm: 34, regionVariant: "HK" as const,
      },
    },
    {
      name: "US LLC Seal · Serrated",
      type: "circle",
      config: {
        width: 440, height: 440, borderWidth: 5, color: black, borderColor: black,
        mainText: "APEX VENTURES LLC", subText: "LIMITED LIABILITY COMPANY\nORGANIZED 2026", code: "DELAWARE", date: "OFFICIAL SEAL",
        mainTextConfig: text(22, "upperArc", "Georgia", { bold: true, inset: 29, wordSpacing: 2 }),
        subTextConfig: text(21, "line", "Georgia", { bold: true, lineSpacing: 8 }),
        codeConfig: text(22, "lowerArc", "Georgia", { bold: true, inset: 31, wordSpacing: 3 }),
        dateConfig: text(17, "line", "Georgia", { bold: true, offsetY: 4 }),
        centerIcon: "none", centerIconSize: 48,
        doubleOuterRing: true, outerRingStyle: "serrated", outerRingTeeth: 76,
        innerRing: true, innerRingRatio: 0.63, innerRingStyle: "double", ringSeparators: "stars",
        physicalWidthMm: 41.28, physicalHeightMm: 41.28, lockPhysicalSize: true, regionVariant: "US",
      },
    },
    {
      name: "Gold Certificate Foil Seal",
      type: "circle",
      config: {
        width: 440, height: 440, borderWidth: 5, color: "#c59624", borderColor: "#c59624",
        mainText: "CERTIFICATE OF ACHIEVEMENT", subText: "EXCELLENCE", code: "EXCELLENCE & DISTINCTION", date: "2026",
        mainTextConfig: text(21, "upperArc", "Georgia", { bold: true, inset: 30, wordSpacing: 2 }),
        subTextConfig: text(27, "line", "Georgia", { bold: true, lineSpacing: 8 }),
        codeConfig: text(21, "lowerArc", "Georgia", { bold: true, inset: 32, wordSpacing: 2 }),
        dateConfig: text(20, "line", "Georgia", { bold: true, offsetY: 4 }),
        centerIcon: "none", centerIconSize: 48, carvingStyle: "yin",
        doubleOuterRing: true, outerRingStyle: "serrated", outerRingTeeth: 64,
        innerRing: true, innerRingRatio: 0.62, innerRingStyle: "double", ringSeparators: "stars",
        physicalWidthMm: 50.8, physicalHeightMm: 50.8, lockPhysicalSize: true, regionVariant: "US",
      },
    },
    {
      name: "USCIS Certified Translation",
      type: "circle",
      config: {
        width: 440, height: 440, borderWidth: 6, color: navy, borderColor: navy,
        mainText: "CERTIFIED TRANSLATION", subText: "LINGUA BRIDGE TRANSLATIONS\nSPANISH → ENGLISH", code: "USCIS 8 CFR § 103.2(b)(3)", date: "ATA #274812",
        mainTextConfig: text(22, "upperArc", "Arial", { bold: true, inset: 26, wordSpacing: 2 }),
        subTextConfig: text(21, "line", "Arial", { bold: true, lineSpacing: 8 }),
        codeConfig: text(20, "lowerArc", "Arial", { bold: true, inset: 28, wordSpacing: 2 }),
        dateConfig: text(16, "line", "Arial", { bold: true, offsetY: 4 }),
        centerIcon: "none", centerIconSize: 48,
        doubleOuterRing: true, outerRingStyle: "solid",
        innerRing: true, innerRingRatio: 0.64, innerRingStyle: "solid", ringSeparators: "stars",
        physicalWidthMm: 44.45, physicalHeightMm: 44.45, lockPhysicalSize: true, regionVariant: "US",
      },
    },
    {
      name: "Certified True Copy · Box",
      type: "rectangle",
      config: {
        width: 520, height: 300, borderWidth: 6, color: navy, borderColor: navy,
        mainText: "CERTIFIED TRUE COPY OF THE ORIGINAL",
        subText: "",
        mainTextConfig: text(22, "line", "Arial", { bold: true }),
        subTextConfig: text(18), codeConfig: text(16), dateConfig: text(16),
        centerIcon: "none", centerIconSize: 40,
        tableRows: [
          { label: "CERTIFIED BY", value: "J. HARRISON, FCA" },
          { label: "CAPACITY", value: "CHARTERED ACCOUNTANT" },
          { label: "DATE", value: "{date}" },
          { label: "SIGNATURE", value: "" },
        ],
        dynamicDateFormat: "DD MMM YYYY", autoTodayDate: true, autoUpdateDateOnStamp: true,
        physicalWidthMm: 63.5, physicalHeightMm: 36.6, lockPhysicalSize: true, regionVariant: "UK",
      },
    },
    {
      name: "Bilingual CN/EN Corporate Seal",
      type: "circle",
      config: {
        width: 400, height: 400, borderWidth: 9, color: red, borderColor: red,
        mainText: "ACME INTERNATIONAL TRADING CO., LTD.",
        innerRingText: "艾克国际贸易有限公司",
        subText: "",
        mainTextConfig: text(22, "upperArc", "Arial", { bold: true, wordSpacing: 1 }),
        innerRingTextConfig: text(27, "upperArc", "SimSun", { wordSpacing: 3 }),
        subTextConfig: text(24), codeConfig: text(18, "lowerArc"), dateConfig: text(18),
        innerRing: true, innerRingRatio: 0.67,
        centerIcon: "star", centerIconSize: 52,
        physicalWidthMm: 42, physicalHeightMm: 42,
      },
    },
    {
      name: "Scalloped Banner Stamp · PATENTED",
      type: "circle",
      config: {
        width: 400, height: 400, borderWidth: 9, color: blue, borderColor: blue,
        mainText: "PATENTED  PATENTED",
        subText: "PATENTED",
        code: "PATENTED  PATENTED",
        mainTextConfig: text(22, "upperArc", "Arial", { bold: true, wordSpacing: 2 }),
        subTextConfig: text(52, "line", "Arial", { bold: true, wordSpacing: 4 }),
        codeConfig: text(22, "lowerArc", "Arial", { bold: true, wordSpacing: 2 }),
        dateConfig: text(18),
        outerRingStyle: "scalloped", bannerStyle: "tilted",
        centerIcon: "none", centerIconSize: 48, distressed: true,
        physicalWidthMm: 42, physicalHeightMm: 42,
      },
    },
    {
      name: "Serrated Badge · CERTIFIED",
      type: "circle",
      config: {
        width: 400, height: 400, borderWidth: 9, color: red, borderColor: red,
        mainText: "QUALITY CONTROL",
        subText: "CERTIFIED",
        code: "QUALITY CONTROL",
        mainTextConfig: text(22, "upperArc", "Arial", { bold: true, wordSpacing: 2 }),
        subTextConfig: text(50, "line", "Arial", { bold: true, wordSpacing: 4 }),
        codeConfig: text(22, "lowerArc", "Arial", { bold: true, wordSpacing: 2 }),
        dateConfig: text(18),
        outerRingStyle: "serratedBand", bannerStyle: "horizontal", bannerVariant: "solidFill",
        centerIcon: "crown", centerIconSize: 44, distressed: true,
        physicalWidthMm: 42, physicalHeightMm: 42,
      },
    },
    {
      name: "Star-Ring Banner · INCREASE",
      type: "circle",
      config: {
        width: 400, height: 400, borderWidth: 9, color: red, borderColor: red,
        mainText: "INCREASE  INCREASE",
        subText: "INCREASE",
        code: "INCREASE  INCREASE",
        mainTextConfig: text(22, "upperArc", "Arial", { bold: true, wordSpacing: 2 }),
        subTextConfig: text(52, "line", "Arial", { bold: true, wordSpacing: 4 }),
        codeConfig: text(22, "lowerArc", "Arial", { bold: true, wordSpacing: 2 }),
        dateConfig: text(18),
        outerRingStyle: "starRing", bannerStyle: "tilted", bannerVariant: "borderless",
        centerIcon: "none", centerIconSize: 48, distressed: true,
        physicalWidthMm: 42, physicalHeightMm: 42,
      },
    },
    {
      name: "Shield Badge · QUALITY VERIFIED",
      type: "circle",
      config: {
        width: 400, height: 400, borderWidth: 9, color: navy, borderColor: navy,
        mainText: "QUALITY ASSURANCE",
        subText: "VERIFIED",
        mainTextConfig: text(19, "upperArc", "Arial", { bold: true, wordSpacing: 1 }),
        subTextConfig: text(44, "line", "Arial", { bold: true, wordSpacing: 3 }),
        codeConfig: text(18, "lowerArc"), dateConfig: text(18),
        outerRingStyle: "shield", bannerStyle: "horizontal", bannerVariant: "solidFill",
        centerIcon: "shieldCheck", centerIconSize: 42,
        physicalWidthMm: 42, physicalHeightMm: 42,
      },
    },
    {
      name: "Diamond QC · PASSED",
      type: "circle",
      config: {
        width: 400, height: 400, borderWidth: 9, color: green, borderColor: green,
        mainText: "",
        subText: "QC PASSED",
        mainTextConfig: text(20, "upperArc", "Arial", { bold: true }),
        subTextConfig: text(42, "line", "Arial", { bold: true, wordSpacing: 2 }),
        codeConfig: text(18, "lowerArc"), dateConfig: text(18),
        outerRingStyle: "diamond", bannerStyle: "horizontal", bannerVariant: "doubleLine",
        centerIcon: "shieldCheck", centerIconSize: 40,
        physicalWidthMm: 42, physicalHeightMm: 42,
      },
    },
  ];

  return items.map((item, idx) => ({
    id: 4000 + idx,
    name: item.name,
    nameKey: item.nameKey || undefined,
    type: item.type,
    config: item.config,
    createdAt: today.toISOString(),
    updatedAt: today.toISOString(),
  }));
}

export function germanTemplates(today = new Date()): SealTemplate[] {
  const navy = "#173d8f";
  const red = "#cf3029";
  const green = "#1b7a43";
  const black = "#1f2937";
  const todayDe = formatSealDate("DD.MM.YYYY", today);
  const text = (
    fontSize: number,
    layout: TextConfig["layout"] = "line",
    fontFamily = "Arial",
    extra: Partial<TextConfig> = {},
  ): TextConfig => ({
    layout,
    fontFamily,
    fontSize,
    offsetY: 0,
    wordSpacing: 0,
    ...extra,
  });

  const items: Array<{ nameKey?: string; name: string; type: SealShape; config: SealConfig }> = [
    {
      nameKey: "kontierungsstempel",
      name: "Kontierungsstempel (60×40 mm)",
      type: "rectangle",
      config: {
        width: 600, height: 400, borderWidth: 7, color: navy, borderColor: navy,
        mainText: "KONTIERUNGSSTEMPEL", subText: "",
        mainTextConfig: text(26, "line", "Arial", { bold: true }),
        subTextConfig: text(16), codeConfig: text(16),
        dateConfig: text(18, "line", "Arial", { color: red, bold: true }),
        centerIcon: "none", centerIconSize: 48,
        tableRows: [
          { label: "Konto / Gegenkonto", value: "4980 / 1200" },
          { label: "Kostenstelle", value: "KST-204" },
          { label: "Betrag (EUR)", value: "1.250,00 €" },
          { label: "Geprüft / Freigabe", value: "[✓] Sachlich & Rechnerisch" },
          { label: "Datum / Kürzel", value: `${todayDe} · M.S.` },
        ],
        physicalWidthMm: 60, physicalHeightMm: 40,
        dynamicDateFormat: "DD.MM.YYYY", regionVariant: "DE",
      },
    },
    {
      nameKey: "kontierungsstempelPro",
      name: "Rechnungsprüfung Pro (74×48 mm)",
      type: "rectangle",
      config: {
        width: 666, height: 432, borderWidth: 7, color: navy, borderColor: navy,
        mainText: "RECHNUNGSPRÜFUNG", subText: "",
        mainTextConfig: text(26, "line", "Arial", { bold: true }),
        subTextConfig: text(16), codeConfig: text(16),
        dateConfig: text(18, "line", "Arial", { color: navy, bold: true }),
        centerIcon: "none", centerIconSize: 48,
        tableRows: [
          { label: "Belegdatum", value: todayDe },
          { label: "Konto", value: "4930" },
          { label: "Gegenkonto", value: "70001" },
          { label: "Kostenstelle", value: "100 · Verwaltung" },
          { label: "Netto / MwSt", value: "840,34 € / 19 %" },
          { label: "Freigegeben", value: "[✓] A. Weber" },
        ],
        physicalWidthMm: 74, physicalHeightMm: 48,
        dynamicDateFormat: "DD.MM.YYYY", regionVariant: "DE",
      },
    },
    {
      nameKey: "eingangsstempel",
      name: "Eingangsstempel Blau/Rot (49×28 mm)",
      type: "rectangle",
      config: {
        width: 490, height: 280, borderWidth: 7, color: navy, borderColor: navy,
        mainText: "MUSTER GMBH", date: todayDe, subText: "EINGEGANGEN",
        mainTextConfig: text(30, "line", "Arial", { bold: true }),
        dateConfig: text(36, "line", "Arial", { color: red, bold: true }),
        subTextConfig: text(28, "line", "Arial", { bold: true }),
        codeConfig: text(18),
        centerIcon: "none", centerIconSize: 48,
        dateBand: true, dividers: true,
        physicalWidthMm: 49, physicalHeightMm: 28,
        dynamicDateFormat: "DD.MM.YYYY", regionVariant: "DE",
        serialPrefix: "Nr. ", serialNumber: 1, serialDigits: 4,
      },
    },
    {
      nameKey: "firmenstempelDe",
      name: "Firmenstempel Deutschland (58×22 mm)",
      type: "rectangle",
      config: {
        width: 580, height: 220, borderWidth: 6, color: black, borderColor: black,
        mainText: "Muster GmbH\nMusterstraße 12 · 10115 Berlin\nTel. 030 1234567 · info@muster-gmbh.de\nHRB 12345 B · Amtsgericht Charlottenburg\nUSt-IdNr. DE123456789",
        subText: "",
        mainTextConfig: text(22, "line", "Arial", { bold: true, align: "left", lineSpacing: 6 }),
        subTextConfig: text(20), codeConfig: text(18), dateConfig: text(18),
        centerIcon: "none", centerIconSize: 48,
        physicalWidthMm: 58, physicalHeightMm: 22, regionVariant: "DE",
      },
    },
    {
      nameKey: "firmenstempelDeCompact",
      name: "Firmenstempel Kompakt · Ohne Rahmen (47×18 mm)",
      type: "rectangle",
      config: {
        width: 470, height: 180, borderWidth: 0, color: navy, borderColor: navy,
        mainText: "Muster GmbH\nMusterstraße 12\n10115 Berlin\nTel. 030 1234567",
        subText: "",
        mainTextConfig: text(24, "line", "Arial", { bold: true, align: "left", lineSpacing: 6 }),
        subTextConfig: text(18), codeConfig: text(16), dateConfig: text(16),
        centerIcon: "none", centerIconSize: 48,
        physicalWidthMm: 47, physicalHeightMm: 18, regionVariant: "DE",
      },
    },
    {
      nameKey: "firmenstempelAt",
      name: "Firmenstempel Österreich (57×21 mm)",
      type: "rectangle",
      config: {
        width: 570, height: 210, borderWidth: 6, color: black, borderColor: black,
        mainText: "Beispiel GmbH\nKärntner Straße 10 · 1010 Wien\nTel. +43 1 1234567 · beispiel.at\nFN 123456a · HG Wien · UID ATU12345678",
        subText: "",
        mainTextConfig: text(22, "line", "Arial", { bold: true, align: "left", lineSpacing: 7 }),
        subTextConfig: text(20), codeConfig: text(18), dateConfig: text(18),
        centerIcon: "none", centerIconSize: 48,
        physicalWidthMm: 57, physicalHeightMm: 21, regionVariant: "AT",
      },
    },
    {
      nameKey: "firmenstempelCh",
      name: "Firmenstempel Schweiz (58×22 mm)",
      type: "rectangle",
      config: {
        width: 580, height: 220, borderWidth: 6, color: navy, borderColor: navy,
        mainText: "Helvetia Consulting AG\nBahnhofstrasse 42 · 8001 Zürich\nTel. +41 44 123 45 67 · helvetia.ch\nCHE-123.456.789 MWST",
        subText: "",
        mainTextConfig: text(23, "line", "Arial", { bold: true, align: "left", lineSpacing: 7 }),
        subTextConfig: text(20), codeConfig: text(18), dateConfig: text(18),
        centerIcon: "none", centerIconSize: 48,
        physicalWidthMm: 58, physicalHeightMm: 22, regionVariant: "CH",
      },
    },
    {
      nameKey: "praxisstempel",
      name: "Praxisstempel (58×22 mm)",
      type: "rectangle",
      config: {
        width: 580, height: 220, borderWidth: 6, color: navy, borderColor: navy,
        mainText: "Dr. med. Anna Weber\nFachärztin für Allgemeinmedizin\nHauptstraße 8 · 80331 München\nTel. 089 1234567 · BSNR 00 000 00 00",
        subText: "",
        mainTextConfig: text(22, "line", "Arial", { bold: true, align: "left", lineSpacing: 7 }),
        subTextConfig: text(20), codeConfig: text(18), dateConfig: text(18),
        centerIcon: "none", centerIconSize: 48,
        physicalWidthMm: 58, physicalHeightMm: 22, regionVariant: "DE",
      },
    },
    {
      nameKey: "bezahltDatum",
      name: "BEZAHLT am · Datum (47×18 mm)",
      type: "rectangle",
      config: {
        width: 470, height: 180, borderWidth: 7, color: green, borderColor: green,
        mainText: "BEZAHLT", date: `am ${todayDe}`, subText: "",
        mainTextConfig: text(34, "line", "Arial", { bold: true }),
        dateConfig: text(24, "line", "Arial", { color: green, bold: true }),
        subTextConfig: text(20), codeConfig: text(18),
        centerIcon: "none", centerIconSize: 48,
        dateBand: true, dividers: true,
        physicalWidthMm: 47, physicalHeightMm: 18,
        dynamicDateFormat: "DD.MM.YYYY", regionVariant: "DE",
      },
    },
    ...[
      { key: "geprueft", name: "GEPRÜFT", color: navy },
      { key: "freigegeben", name: "FREIGEGEBEN", color: green },
      { key: "gebucht", name: "GEBUCHT", color: navy },
      { key: "kopieDe", name: "KOPIE", color: red },
      { key: "entwurfDe", name: "ENTWURF", color: black },
    ].map(({ key, name, color }) => ({
      nameKey: key,
      name: `${name} (47×18 mm)`,
      type: "rectangle" as SealShape,
      config: {
        width: 470, height: 180, borderWidth: 7, color, borderColor: color,
        mainText: name, subText: "",
        mainTextConfig: text(42, "line", "Arial", { bold: true }),
        subTextConfig: text(20), codeConfig: text(18), dateConfig: text(18),
        centerIcon: "none" as const, centerIconSize: 48,
        physicalWidthMm: 47, physicalHeightMm: 18, regionVariant: "DE" as const,
      },
    })),
    {
      nameKey: "rundstempelDe",
      name: "Firmen-Rundstempel (Ø 40 mm)",
      type: "circle",
      config: {
        width: 400, height: 400, borderWidth: 10, color: navy, borderColor: navy,
        mainText: "MUSTER GMBH", subText: "BERLIN", code: "UST-IDNR. DE123456789",
        mainTextConfig: text(28, "upperArc", "Arial", { bold: true }),
        subTextConfig: text(26, "line", "Arial", { bold: true }),
        codeConfig: text(22, "lowerArc", "Arial", { bold: true }), dateConfig: text(18),
        centerIcon: "none", centerIconSize: 48, innerRing: true,
        physicalWidthMm: 40, physicalHeightMm: 40, regionVariant: "DE",
      },
    },
    {
      nameKey: "",
      name: "Wareneingangsstempel · Prüfung (66×45 mm)",
      type: "rectangle",
      config: {
        width: 660, height: 450, borderWidth: 7, color: navy, borderColor: navy,
        mainText: "WARENEINGANG · PRÜFUNG", subText: "",
        mainTextConfig: text(24, "line", "Arial", { bold: true }),
        subTextConfig: text(16), codeConfig: text(16),
        dateConfig: text(18, "line", "Arial", { color: red, bold: true }),
        centerIcon: "none", centerIconSize: 48,
        tableRows: [
          { label: "Eingangsdatum", value: todayDe },
          { label: "Verpackung i.O.", value: "[ ] Ja   [ ] Nein" },
          { label: "Ware vollständig", value: "[ ] Ja   [ ] Mangel:" },
          { label: "Geprüft / Kürzel", value: "____________" },
        ],
        physicalWidthMm: 66, physicalHeightMm: 45,
        dynamicDateFormat: "DD.MM.YYYY", regionVariant: "DE",
      },
    },
    ...[
      { name: "FERTIGUNG FREIGEGEBEN", color: green, w: 540, mm: 54 },
      { name: "NUR ZUR INFORMATION", color: navy, w: 540, mm: 54 },
      { name: "AUSGESCHIEDEN", color: black, w: 470, mm: 47 },
    ].map(({ name, color, w, mm }) => ({
      nameKey: "",
      name: `${name} (${mm}×18 mm)`,
      type: "rectangle" as SealShape,
      config: {
        width: w, height: 180, borderWidth: 7, color, borderColor: color,
        mainText: name, subText: "",
        mainTextConfig: text(30, "line", "Arial", { bold: true }),
        subTextConfig: text(20), codeConfig: text(18), dateConfig: text(18),
        centerIcon: "none" as const, centerIconSize: 48,
        physicalWidthMm: mm, physicalHeightMm: 18, regionVariant: "DE" as const,
      },
    })),
  ];

  return items.map((item, idx) => ({
    id: 5000 + idx,
    name: item.name,
    nameKey: item.nameKey,
    type: item.type,
    config: item.config,
    createdAt: today.toISOString(),
    updatedAt: today.toISOString(),
  }));
}

export function frenchTemplates(today = new Date()): SealTemplate[] {
  const navy = "#173d8f";
  const red = "#cf3029";
  const green = "#1b7a43";
  const black = "#1f2937";
  const todayFr = formatSealDate("DD/MM/YYYY", today);
  const text = (
    fontSize: number,
    layout: TextConfig["layout"] = "line",
    fontFamily = "Arial",
    extra: Partial<TextConfig> = {},
  ): TextConfig => ({
    layout,
    fontFamily,
    fontSize,
    offsetY: 0,
    wordSpacing: 0,
    ...extra,
  });

  const items: Array<{ nameKey?: string; name: string; type: SealShape; config: SealConfig }> = [
    {
      nameKey: "cachetSocieteFr",
      name: "Cachet Commercial France (58×22 mm)",
      type: "rectangle",
      config: {
        width: 580, height: 220, borderWidth: 6, color: navy, borderColor: navy,
        mainText: "SOCIÉTÉ EXEMPLE SAS\nSAS au capital de 10 000 €\n12 Rue de la Paix · 75002 Paris\nSIRET 123 456 789 00012 · RCS Paris\nTVA FR12123456789 · Code APE 6201Z",
        subText: "",
        mainTextConfig: text(21, "line", "Arial", { bold: true, align: "left", lineSpacing: 6 }),
        subTextConfig: text(18), codeConfig: text(18), dateConfig: text(18),
        centerIcon: "none", centerIconSize: 48,
        physicalWidthMm: 58, physicalHeightMm: 22, regionVariant: "FR",
      },
    },
    {
      nameKey: "cachetSocieteFrGrand",
      name: "Cachet Complet NAF/APE 2025 (60×33 mm)",
      type: "rectangle",
      config: {
        width: 600, height: 330, borderWidth: 6, color: navy, borderColor: navy,
        mainText: "SOCIÉTÉ EXEMPLE SAS\nSAS au capital de 50 000 €\n12 Rue de la Paix · 75002 Paris\nTél. 01 42 68 55 00 · contact@exemple.fr\nSIRET 123 456 789 00012 · RCS Paris\nTVA Intracom. FR12123456789\nCode APE / NAF 2025 : 62.01Y",
        subText: "",
        mainTextConfig: text(22, "line", "Arial", { bold: true, align: "left", lineSpacing: 7 }),
        subTextConfig: text(18), codeConfig: text(18), dateConfig: text(18),
        centerIcon: "none", centerIconSize: 48,
        physicalWidthMm: 60, physicalHeightMm: 33, regionVariant: "FR",
      },
    },
    {
      nameKey: "cachetBelgique",
      name: "Cachet Belgique BCE 1XXX (58×22 mm)",
      type: "rectangle",
      config: {
        width: 580, height: 220, borderWidth: 6, color: navy, borderColor: navy,
        mainText: "EXEMPLE SRL\nAvenue Louise 54 · 1050 Bruxelles\nBCE 1001.234.567\nTVA BE1001.234.567\ncontact@exemple.be",
        subText: "",
        mainTextConfig: text(22, "line", "Arial", { bold: true, align: "left", lineSpacing: 6 }),
        subTextConfig: text(18), codeConfig: text(18), dateConfig: text(18),
        centerIcon: "none", centerIconSize: 48,
        physicalWidthMm: 58, physicalHeightMm: 22, regionVariant: "BE",
      },
    },
    {
      nameKey: "cachetBelgique0",
      name: "Cachet Belgique BCE 0XXX (58×22 mm)",
      type: "rectangle",
      config: {
        width: 580, height: 220, borderWidth: 6, color: black, borderColor: black,
        mainText: "EXEMPLE SA\nRue Royale 12 · 1000 Bruxelles\nBCE 0899.123.456\nTVA BE0899.123.456\ncontact@exemple.be",
        subText: "",
        mainTextConfig: text(22, "line", "Arial", { bold: true, align: "left", lineSpacing: 6 }),
        subTextConfig: text(18), codeConfig: text(18), dateConfig: text(18),
        centerIcon: "none", centerIconSize: 48,
        physicalWidthMm: 58, physicalHeightMm: 22, regionVariant: "BE",
      },
    },
    {
      nameKey: "cachetQuebec",
      name: "Cachet Québec Inc./Ltée (58×22 mm)",
      type: "rectangle",
      config: {
        width: 580, height: 220, borderWidth: 6, color: navy, borderColor: navy,
        mainText: "ENTREPRISE EXEMPLE INC.\n1000 Rue Saint-Jacques\nMontréal (QC) H3C 1G7\nTél. 514-555-0199",
        subText: "",
        mainTextConfig: text(23, "line", "Arial", { bold: true, align: "left", lineSpacing: 7 }),
        subTextConfig: text(18), codeConfig: text(18), dateConfig: text(18),
        centerIcon: "none", centerIconSize: 48,
        physicalWidthMm: 58, physicalHeightMm: 22, regionVariant: "QC",
      },
    },
    {
      nameKey: "tamponRecuLe",
      name: "Tampon REÇU LE Bicolore (49×28 mm)",
      type: "rectangle",
      config: {
        width: 490, height: 280, borderWidth: 7, color: navy, borderColor: navy,
        mainText: "REÇU LE", date: todayFr, subText: "SOCIÉTÉ EXEMPLE",
        mainTextConfig: text(28, "line", "Arial", { bold: true }),
        dateConfig: text(34, "line", "Arial", { color: red, bold: true }),
        subTextConfig: text(26, "line", "Arial", { bold: true }),
        codeConfig: text(18),
        centerIcon: "none", centerIconSize: 48,
        dateBand: true, dividers: true,
        physicalWidthMm: 49, physicalHeightMm: 28,
        dynamicDateFormat: "DD/MM/YYYY", regionVariant: "FR",
        serialPrefix: "N° ", serialNumber: 1, serialDigits: 4,
      },
    },
    {
      nameKey: "tamponBonPourAccord",
      name: "BON POUR ACCORD · Devis (49×28 mm)",
      type: "rectangle",
      config: {
        width: 490, height: 280, borderWidth: 7, color: navy, borderColor: navy,
        mainText: "BON POUR ACCORD", date: todayFr, subText: "Signature :",
        mainTextConfig: text(28, "line", "Arial", { bold: true }),
        dateConfig: text(30, "line", "Arial", { color: red, bold: true }),
        subTextConfig: text(24, "line", "Arial"),
        codeConfig: text(18),
        centerIcon: "none", centerIconSize: 48,
        dateBand: true, dividers: true,
        physicalWidthMm: 49, physicalHeightMm: 28,
        dynamicDateFormat: "DD/MM/YYYY", regionVariant: "FR",
      },
    },
    {
      nameKey: "tamponPayeLe",
      name: "Tampon PAYÉ LE (49×28 mm)",
      type: "rectangle",
      config: {
        width: 490, height: 280, borderWidth: 7, color: green, borderColor: green,
        mainText: "PAYÉ LE", date: todayFr, subText: "Réf. : VIR-2026-01",
        mainTextConfig: text(30, "line", "Arial", { bold: true }),
        dateConfig: text(32, "line", "Arial", { color: green, bold: true }),
        subTextConfig: text(22, "line", "Arial"),
        codeConfig: text(18),
        centerIcon: "none", centerIconSize: 48,
        dateBand: true, dividers: true,
        physicalWidthMm: 49, physicalHeightMm: 28,
        dynamicDateFormat: "DD/MM/YYYY", regionVariant: "FR",
        serialPrefix: "N° ", serialNumber: 1, serialDigits: 4,
      },
    },
    {
      nameKey: "tamponComptabilise",
      name: "Grille COMPTABILISÉ (60×40 mm)",
      type: "rectangle",
      config: {
        width: 600, height: 400, borderWidth: 7, color: navy, borderColor: navy,
        mainText: "COMPTABILISÉ", subText: "",
        mainTextConfig: text(28, "line", "Arial", { bold: true }),
        subTextConfig: text(16), codeConfig: text(16),
        dateConfig: text(18, "line", "Arial", { color: red, bold: true }),
        centerIcon: "none", centerIconSize: 48,
        tableRows: [
          { label: "Journal", value: "AC · Achats" },
          { label: "Compte", value: "606100" },
          { label: "Date", value: todayFr },
          { label: "Montant TTC", value: "1 200,00 €" },
          { label: "Visa", value: "J.D." },
        ],
        physicalWidthMm: 60, physicalHeightMm: 40,
        dynamicDateFormat: "DD/MM/YYYY", regionVariant: "FR",
      },
    },
    {
      nameKey: "cachetMicroEntrepreneur",
      name: "Micro-Entrepreneur · Sans Cadre (47×18 mm)",
      type: "rectangle",
      config: {
        width: 470, height: 180, borderWidth: 0, color: black, borderColor: black,
        mainText: "Jean Dupont · Micro-entrepreneur\n24 Rue Victor Hugo · 69002 Lyon\nSIRET 987 654 321 00018\nCode APE 7022Z",
        subText: "",
        mainTextConfig: text(22, "line", "Arial", { bold: true, align: "left", lineSpacing: 6 }),
        subTextConfig: text(18), codeConfig: text(16), dateConfig: text(16),
        centerIcon: "none", centerIconSize: 48,
        physicalWidthMm: 47, physicalHeightMm: 18, regionVariant: "FR",
      },
    },
    {
      nameKey: "cachetAssociation1901",
      name: "Association Loi 1901 · RNA (47×18 mm)",
      type: "rectangle",
      config: {
        width: 470, height: 180, borderWidth: 5, color: navy, borderColor: navy,
        mainText: "ASSOCIATION EXEMPLE\nAssociation loi 1901\n10 Place Bellecour · 69002 Lyon\nRNA W691000000",
        subText: "",
        mainTextConfig: text(20, "line", "Arial", { bold: true, align: "left", lineSpacing: 5 }),
        subTextConfig: text(18), codeConfig: text(16), dateConfig: text(16),
        centerIcon: "none", centerIconSize: 48,
        physicalWidthMm: 47, physicalHeightMm: 18, regionVariant: "FR",
      },
    },
    ...[
      { key: "payeFr", name: "PAYÉ", color: green },
      { key: "comptabiliseFr", name: "COMPTABILISÉ", color: navy },
      { key: "confidentielFr", name: "CONFIDENTIEL", color: red },
      { key: "copieFr", name: "COPIE", color: red },
      { key: "urgentFr", name: "URGENT", color: red },
      { key: "brouillonFr", name: "BROUILLON", color: black },
    ].map(({ key, name, color }) => ({
      nameKey: key,
      name: `${name} (47×18 mm)`,
      type: "rectangle" as SealShape,
      config: {
        width: 470, height: 180, borderWidth: 7, color, borderColor: color,
        mainText: name, subText: "",
        mainTextConfig: text(40, "line", "Arial", { bold: true }),
        subTextConfig: text(20), codeConfig: text(18), dateConfig: text(18),
        centerIcon: "none" as const, centerIconSize: 48,
        physicalWidthMm: 47, physicalHeightMm: 18, regionVariant: "FR" as const,
      },
    })),
    {
      nameKey: "cachetRondFr",
      name: "Cachet Rond Société (Ø 45 mm)",
      type: "circle",
      config: {
        width: 400, height: 400, borderWidth: 10, color: navy, borderColor: navy,
        mainText: "SOCIÉTÉ EXEMPLE SAS", subText: "PARIS", code: "SIRET 123 456 789 00012",
        mainTextConfig: text(25, "upperArc", "Arial", { bold: true }),
        subTextConfig: text(26, "line", "Arial", { bold: true }),
        codeConfig: text(21, "lowerArc", "Arial", { bold: true }), dateConfig: text(18),
        centerIcon: "none", centerIconSize: 48, innerRing: true,
        physicalWidthMm: 45, physicalHeightMm: 45, regionVariant: "FR",
      },
    },
    {
      nameKey: "",
      name: "RÉCEPTIONNÉ · Contrôle Colis (58×36 mm)",
      type: "rectangle",
      config: {
        width: 580, height: 360, borderWidth: 7, color: navy, borderColor: navy,
        mainText: "RÉCEPTIONNÉ · CONTRÔLE", subText: "",
        mainTextConfig: text(24, "line", "Arial", { bold: true }),
        subTextConfig: text(16), codeConfig: text(16),
        dateConfig: text(18, "line", "Arial", { color: red, bold: true }),
        centerIcon: "none", centerIconSize: 48,
        tableRows: [
          { label: "Date", value: todayFr },
          { label: "Colis / Quantité", value: "____ / ____" },
          { label: "État / Anomalie", value: "[ ] Conforme  [ ] Préciser :" },
          { label: "Visa réception", value: "____________" },
        ],
        physicalWidthMm: 58, physicalHeightMm: 36,
        dynamicDateFormat: "DD/MM/YYYY", regionVariant: "FR",
      },
    },
    {
      nameKey: "",
      name: "ACQUITTÉ · Facture Soldée (49×28 mm)",
      type: "rectangle",
      config: {
        width: 490, height: 280, borderWidth: 7, color: green, borderColor: green,
        mainText: "ACQUITTÉ", date: todayFr, subText: "Mode : Virement / CB",
        mainTextConfig: text(34, "line", "Arial", { bold: true }),
        dateConfig: text(30, "line", "Arial", { color: green, bold: true }),
        subTextConfig: text(22, "line", "Arial"),
        codeConfig: text(18),
        centerIcon: "none", centerIconSize: 48,
        dateBand: true, dividers: true,
        physicalWidthMm: 49, physicalHeightMm: 28,
        dynamicDateFormat: "DD/MM/YYYY", regionVariant: "FR",
      },
    },
    ...[
      { name: "BON POUR EXÉCUTION (BPE)", color: red, w: 540 },
      { name: "PILON · SORTI DES COLLECTIONS", color: black, w: 560 },
    ].map(({ name, color, w }) => {
      const mm = Math.round(w / 10);
      return {
        nameKey: "",
        name: `${name} (${mm}×18 mm)`,
        type: "rectangle" as SealShape,
        config: {
          width: w, height: 180, borderWidth: 7, color, borderColor: color,
          mainText: name, subText: "",
          mainTextConfig: text(28, "line", "Arial", { bold: true }),
          subTextConfig: text(20), codeConfig: text(18), dateConfig: text(18),
          centerIcon: "none" as const, centerIconSize: 48,
          physicalWidthMm: mm, physicalHeightMm: 18, regionVariant: "FR" as const,
        },
      };
    }),
  ];

  return items.map((item, idx) => ({
    id: 6000 + idx,
    name: item.name,
    nameKey: item.nameKey,
    type: item.type,
    config: item.config,
    createdAt: today.toISOString(),
    updatedAt: today.toISOString(),
  }));
}
