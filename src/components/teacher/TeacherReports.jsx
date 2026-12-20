import React, { useState } from "react";
import { collection, query, where, getDocs, addDoc, serverTimestamp } from "firebase/firestore";
import {
  ShieldAlert,
  FileText,
  FileSpreadsheet,
  AlertTriangle,
  ChevronDown,
  Sparkles,
  CheckCircle2,
  Calendar,
} from "lucide-react";
import { db } from "../../firebase";
import { useNotifications } from "../../contexts/NotificationContext";
import { useClassMeta, rollNumbersFor } from "../../lib/useClassMeta";
import { PageHeader, StatusBadge } from "../ui";
import { ConfirmDialog } from "../shared/UIBits";

import * as XLSX from "xlsx";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";

export default function TeacherReports({ profile }) {
  const meta = useClassMeta(profile.classAssigned);
  const rollNumbers = rollNumbersFor(meta.strength || 34);
  const { pushToast } = useNotifications();

  // Dynamically default to current calendar month (YYYY-MM)
  const [selectedMonth, setSelectedMonth] = useState(() =>
    new Date().toISOString().slice(0, 7)
  );
  const [showGenerateMenu, setShowGenerateMenu] = useState(false);

  const [isAlerting, setIsAlerting] = useState(false);
  const [isExportingPDF, setIsExportingPDF] = useState(false);
  const [isExportingExcel, setIsExportingExcel] = useState(false);
  const [isSeeding, setIsSeeding] = useState(false);
  const [showSeedConfirm, setShowSeedConfirm] = useState(false);

  const targetClass =
    profile.classAssigned === "None" || !profile.classAssigned
      ? "Class 4"
      : profile.classAssigned;

  // ---------------------------------------------------------------------------
  // SAFE DEMO ATTENDANCE SEEDER
  // ---------------------------------------------------------------------------
  const seedDemoData = async () => {
    setShowSeedConfirm(false);
    const targetMonth = selectedMonth || new Date().toISOString().slice(0, 7);

    setIsSeeding(true);
    pushToast("Generating Data", `Populating working days for ${targetClass}...`, "info");

    try {
      const [yearStr, monthStr] = targetMonth.split("-");
      const year = parseInt(yearStr);
      const month = parseInt(monthStr);
      const daysInMonth = new Date(year, month, 0).getDate();

      const qExisting = query(
        collection(db, "attendance_logs"),
        where("class", "==", targetClass)
      );
      const snapExisting = await getDocs(qExisting);

      const existingDays = new Set();
      snapExisting.docs.forEach((d) => {
        const dDate = d.data().date;
        if (dDate && dDate.startsWith(targetMonth)) {
          const dayNum = new Date(dDate).getDate();
          existingDays.add(dayNum);
        }
      });

      const totalStudents = meta.strength || 34;
      const addPromises = [];

      for (let day = 1; day <= daysInMonth; day++) {
        const dateObj = new Date(year, month - 1, day, 10, 0, 0);
        const dayOfWeek = dateObj.getDay();

        // Skip Sundays (0) and days that already exist in database
        if (dayOfWeek === 0 || existingDays.has(day)) continue;

        const dateStr = dateObj.toISOString();
        const presentList = [];

        for (let roll = 1; roll <= totalStudents; roll++) {
          if (roll === 3 && day % 3 === 0) continue;
          if (roll === 8 && day % 2 === 0) continue;

          const isPresent = Math.random() > 0.08;
          if (isPresent) {
            presentList.push(roll);
          }
        }

        addPromises.push(
          addDoc(collection(db, "attendance_logs"), {
            class: targetClass,
            teacher_name: profile.name || "Class Teacher",
            date: dateStr,
            present_students: presentList,
            status: "Original Record",
            timestamp: serverTimestamp(),
          })
        );
      }

      if (addPromises.length === 0) {
        pushToast(
          "Already Populated",
          "All working days for this month already have attendance records.",
          "info"
        );
      } else {
        await Promise.all(addPromises);
        pushToast(
          "Demo Data Ready",
          `Successfully generated ${addPromises.length} working days for ${targetMonth}!`,
          "success"
        );
      }
    } catch (err) {
      console.error("Seeding Error:", err);
      pushToast(
        "Seeding Failed",
        err.message || "Could not generate attendance entries.",
        "error"
      );
    } finally {
      setIsSeeding(false);
    }
  };

  // ---------------------------------------------------------------------------
  // ADVANCED DATA COMPILATION ENGINE
  // ---------------------------------------------------------------------------
  const compileAdvancedReport = async () => {
    if (!selectedMonth) {
      pushToast("Select Month", "Please select a month to generate a report.", "error");
      return null;
    }

    try {
      const qStudents = query(
        collection(db, "student_profiles"),
        where("classAssigned", "==", targetClass)
      );
      const snapStudents = await getDocs(qStudents);
      const studentMap = {};
      let totalBoys = 0;
      let totalGirls = 0;
      let maxRoll = 0;

      snapStudents.docs.forEach((d) => {
        const data = d.data();
        if (data.rollNo) {
          const roll = Number(data.rollNo);
          if (roll > maxRoll) maxRoll = roll;

          const isGirl = data.gender?.toLowerCase() === "female";
          if (isGirl) totalGirls++;
          else totalBoys++;

          studentMap[roll] = {
            uid: d.id,
            name: data.name || `Student ${roll}`,
            isGirl: isGirl,
            dob: data.dob || "",
            grNo: data.grNo || "",
          };
        }
      });

      const effectiveRolls =
        maxRoll > 0 ? Array.from({ length: maxRoll }, (_, i) => i + 1) : rollNumbers;

      effectiveRolls.forEach((roll) => {
        if (!studentMap[roll]) {
          studentMap[roll] = {
            uid: null,
            name: `Student ${roll}`,
            isGirl: false,
            dob: "",
            grNo: "",
          };
          totalBoys++;
        }
      });

      const qLogs = query(
        collection(db, "attendance_logs"),
        where("class", "==", targetClass)
      );
      const snapLogs = await getDocs(qLogs);
      const monthlyLogs = snapLogs.docs
        .map((d) => d.data())
        .filter((log) => {
          const dStr = log.dateStr || (log.date ? String(log.date).slice(0, 10) : "");
          return dStr.startsWith(selectedMonth);
        });

      const workingDaysCount = monthlyLogs.length;
      if (workingDaysCount === 0) {
        pushToast("No Records", `No attendance logged for ${selectedMonth}.`, "error");
        return null;
      }

      const [yearStr, monthStr] = selectedMonth.split("-");
      const year = parseInt(yearStr);
      const month = parseInt(monthStr);
      const daysInMonth = new Date(year, month, 0).getDate();

      const dailyLogs = {};
      monthlyLogs.forEach((log) => {
        const day = new Date(log.date).getDate();
        dailyLogs[day] = log.present_students || [];
      });

      return {
        studentMap,
        effectiveRolls,
        dailyLogs,
        daysInMonth,
        workingDaysCount,
        totalBoys,
        totalGirls,
        targetClass,
      };
    } catch (err) {
      console.error(err);
      pushToast("Database Error", "Failed to compile report data.", "error");
      return null;
    }
  };

  const getAge = (dobString) => {
    if (!dobString) return "";
    const birthDate = new Date(dobString);
    if (isNaN(birthDate.getTime())) return "";
    const difference = Date.now() - birthDate.getTime();
    return Math.floor(difference / (1000 * 60 * 60 * 24 * 365.25)).toString();
  };

  // ---------------------------------------------------------------------------
  // EXPORT TO EXCEL
  // ---------------------------------------------------------------------------
  const exportExcel = async () => {
    setIsExportingExcel(true);
    setShowGenerateMenu(false);

    try {
      const data = await compileAdvancedReport();
      if (!data) return;

      const {
        studentMap,
        effectiveRolls,
        dailyLogs,
        daysInMonth,
        workingDaysCount,
        targetClass: cls,
      } = data;

      const excelRows = effectiveRolls.map((roll) => {
        const s = studentMap[roll];
        let presentCount = 0;

        const rowData = { "GR No.": s.grNo, "Roll No": roll, "Student Name": s.name };

        for (let i = 1; i <= daysInMonth; i++) {
          if (dailyLogs[i]) {
            const isP = dailyLogs[i].includes(roll);
            rowData[`Day ${i}`] = isP ? "P" : "A";
            if (isP) presentCount++;
          } else {
            rowData[`Day ${i}`] = "-";
          }
        }

        rowData["Total Present"] = presentCount;
        rowData["DOB"] = s.dob || "-";
        rowData["Age"] = getAge(s.dob) || "-";
        rowData["Remarks"] = presentCount / workingDaysCount < 0.75 ? "Defaulter" : "";

        return rowData;
      });

      const worksheet = XLSX.utils.json_to_sheet(excelRows);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Attendance Register");
      XLSX.writeFile(workbook, `GES_Register_${cls}_${selectedMonth}.xlsx`);
      pushToast("Excel Generated", "Register downloaded successfully.", "success");
    } catch (err) {
      console.error("Excel Error:", err);
      pushToast("Export Failed", "Error generating the Excel file.", "error");
    } finally {
      setIsExportingExcel(false);
    }
  };

  // ---------------------------------------------------------------------------
  // EXPORT TO PDF (Formatted for Clean Alignment)
  // ---------------------------------------------------------------------------
  const exportPDF = async () => {
    setIsExportingPDF(true);
    setShowGenerateMenu(false);

    try {
      const data = await compileAdvancedReport();
      if (!data) {
        setIsExportingPDF(false);
        return;
      }

      const {
        studentMap,
        effectiveRolls,
        dailyLogs,
        daysInMonth,
        workingDaysCount,
        totalBoys,
        totalGirls,
        targetClass: cls,
      } = data;

      const pdfDoc = new jsPDF("landscape", "mm", "a4");

      pdfDoc.setFontSize(16);
      pdfDoc.setTextColor(30, 41, 59);
      pdfDoc.text("G.E.S. Education Society", 8, 12);

      pdfDoc.setFontSize(11);
      const [yearStr, monthStr] = selectedMonth.split("-");
      const monthName = new Date(parseInt(yearStr), parseInt(monthStr) - 1).toLocaleString(
        "default",
        { month: "long", year: "numeric" }
      );
      pdfDoc.text(`Official Monthly Attendance Register: ${monthName}`, 8, 18);

      pdfDoc.setFontSize(9);
      pdfDoc.setTextColor(100, 116, 139);
      pdfDoc.text(`Class: ${cls}   |   Total Working Days: ${workingDaysCount}`, 8, 24);

      const headers = ["GR No.", "Roll", "Student's Surname, Name & Father"];
      for (let i = 1; i <= daysInMonth; i++) headers.push(i.toString());
      headers.push("Total", "DOB", "Age", "Remarks");

      const bodyRows = [];
      const dailyBoysP = Array(daysInMonth + 1).fill(0);
      const dailyGirlsP = Array(daysInMonth + 1).fill(0);
      let monthBoysP = 0;
      let monthGirlsP = 0;

      effectiveRolls.forEach((roll) => {
        const s = studentMap[roll];
        const row = [s.grNo, roll.toString(), s.name];
        let presentCount = 0;

        for (let i = 1; i <= daysInMonth; i++) {
          if (dailyLogs[i]) {
            const isP = dailyLogs[i].includes(roll);
            row.push(isP ? "P" : "A");

            if (isP) {
              presentCount++;
              if (s.isGirl) {
                dailyGirlsP[i]++;
                monthGirlsP++;
              } else {
                dailyBoysP[i]++;
                monthBoysP++;
              }
            }
          } else {
            row.push("");
          }
        }

        row.push(presentCount.toString());
        row.push(s.dob || "");
        row.push(getAge(s.dob));
        row.push(presentCount / workingDaysCount < 0.75 ? "Defaulter" : "");
        bodyRows.push(row);
      });

      const footRows = [];
      const createTallyRow = (label, dataArray, isPresentCheck, totalGroup) => {
        const row = ["", "", label];
        for (let i = 1; i <= daysInMonth; i++) {
          if (dailyLogs[i]) {
            const count = isPresentCheck ? dataArray[i] : totalGroup - dataArray[i];
            row.push(count.toString());
          } else {
            row.push("");
          }
        }
        row.push("", "", "", "");
        return row;
      };

      footRows.push(createTallyRow("Boys Present", dailyBoysP, true, totalBoys));
      footRows.push(createTallyRow("Boys Absent", dailyBoysP, false, totalBoys));
      footRows.push(createTallyRow("Girls Present", dailyGirlsP, true, totalGirls));
      footRows.push(createTallyRow("Girls Absent", dailyGirlsP, false, totalGirls));

      const columnStylesConfig = {
        0: { halign: "center", cellWidth: 12 },
        1: { halign: "center", cellWidth: 8 },
        2: { cellWidth: 42 },
        [3 + daysInMonth]: { halign: "center", cellWidth: 10 },
        [3 + daysInMonth + 1]: { halign: "center", cellWidth: 17 },
        [3 + daysInMonth + 2]: { halign: "center", cellWidth: 8 },
        [3 + daysInMonth + 3]: { halign: "center", cellWidth: 16 },
      };

      for (let i = 3; i < 3 + daysInMonth; i++) {
        columnStylesConfig[i] = { halign: "center", cellWidth: 5.38 };
      }

      autoTable(pdfDoc, {
        head: [headers],
        body: bodyRows,
        foot: footRows,
        startY: 28,
        margin: { left: 8, right: 8, top: 10, bottom: 10 },
        theme: "grid",
        styles: {
          fontSize: 6,
          cellPadding: { top: 1.2, bottom: 1.2, left: 0.2, right: 0.2 },
          lineColor: [200, 200, 200],
          lineWidth: 0.1,
          overflow: "visible",
        },
        headStyles: {
          fillColor: [241, 245, 249],
          textColor: [30, 41, 59],
          fontStyle: "bold",
          halign: "center",
          fontSize: 6,
          cellPadding: { top: 1.5, bottom: 1.5, left: 0.2, right: 0.2 },
        },
        footStyles: {
          fillColor: [248, 250, 252],
          textColor: [30, 41, 59],
          fontStyle: "bold",
          fontSize: 6,
          cellPadding: { top: 1.5, bottom: 1.5, left: 0.2, right: 0.2 },
        },
        columnStyles: columnStylesConfig,
        didParseCell: function (data) {
          if (data.column.index >= 3 && data.column.index < 3 + daysInMonth) {
            data.cell.styles.halign = "center";
            const dayNum = data.column.index - 2;

            if (data.section === "body" || data.section === "foot") {
              if (!dailyLogs[dayNum]) {
                data.cell.styles.fillColor = [235, 235, 235];
              }
            }

            if (data.section === "body" && data.cell.raw === "P")
              data.cell.styles.textColor = [16, 185, 129];
            if (data.section === "body" && data.cell.raw === "A")
              data.cell.styles.textColor = [225, 29, 72];
          }

          if (
            data.section === "body" &&
            data.column.index === 3 + daysInMonth + 3 &&
            data.cell.raw === "Defaulter"
          ) {
            data.cell.styles.textColor = [225, 29, 72];
            data.cell.styles.fontStyle = "bold";
          }
        },
      });

      const finalY = pdfDoc.lastAutoTable.finalY + 8;
      pdfDoc.setFontSize(9);
      pdfDoc.setTextColor(30, 41, 59);
      pdfDoc.setFont(undefined, "bold");
      pdfDoc.text("Monthly Summary Tally", 8, finalY);

      pdfDoc.setFont(undefined, "normal");
      const avgBoys = workingDaysCount > 0 ? (monthBoysP / workingDaysCount).toFixed(1) : 0;
      const avgGirls = workingDaysCount > 0 ? (monthGirlsP / workingDaysCount).toFixed(1) : 0;

      pdfDoc.text(`Total Working Days: ${workingDaysCount}`, 8, finalY + 6);
      pdfDoc.text(`Total Boys Present in Month: ${monthBoysP}`, 8, finalY + 11);
      pdfDoc.text(`Total Girls Present in Month: ${monthGirlsP}`, 8, finalY + 16);

      pdfDoc.text(`Average Boys Present/Day: ${avgBoys}`, 75, finalY + 11);
      pdfDoc.text(`Average Girls Present/Day: ${avgGirls}`, 75, finalY + 16);

      pdfDoc.save(`GES_Register_${cls}_${selectedMonth}.pdf`);
      pushToast("PDF Generated", "Official Register downloaded successfully.", "success");
    } catch (err) {
      console.error("PDF Error:", err);
      pushToast("Export Failed", "Error generating the PDF file.", "error");
    } finally {
      setIsExportingPDF(false);
    }
  };

  const runAlertScan = async () => {
    setIsAlerting(true);
    try {
      const data = await compileAdvancedReport();
      if (!data) return;

      const { studentMap, effectiveRolls, dailyLogs, daysInMonth, workingDaysCount } = data;
      const defaulters = [];

      effectiveRolls.forEach((roll) => {
        let pCount = 0;
        for (let i = 1; i <= daysInMonth; i++) {
          if (dailyLogs[i] && dailyLogs[i].includes(roll)) pCount++;
        }
        const pct = Math.round((pCount / workingDaysCount) * 100);
        if (pct < 75 && studentMap[roll]?.uid) {
          defaulters.push({
            roll,
            uid: studentMap[roll].uid,
            name: studentMap[roll].name,
            percentage: pct,
          });
        }
      });

      if (defaulters.length === 0) {
        pushToast(
          "Scan Complete",
          "Excellent! No registered students are below 75% attendance this month.",
          "success"
        );
      } else {
        await Promise.all(
          defaulters.map((d) =>
            addDoc(collection(db, "defaulter_alerts"), {
              studentUid: d.uid,
              studentName: d.name,
              classAssigned: targetClass,
              rollNo: d.roll,
              month: selectedMonth,
              percentage: d.percentage,
              flaggedBy: profile.name || "Class Teacher",
              flaggedByUid: profile.uid,
              timestamp: serverTimestamp(),
            })
          )
        );
        pushToast(
          "Alerts Dispatched",
          `Short-attendance warnings sent to ${defaulters.length} student(s) below 75%.`,
          "success"
        );
      }
    } catch (err) {
      console.error("Alert Scan Error:", err);
      pushToast(
        "Scan Failed",
        "Could not dispatch short-attendance alerts. Try again.",
        "error"
      );
    } finally {
      setIsAlerting(false);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in pb-12">
      <PageHeader
        title="Monthly Reports & Register"
        subtitle="Export official attendance register sheets in PDF or Excel and dispatch automated defaulter alerts."
        badge={<StatusBadge tone="indigo">{targetClass}</StatusBadge>}
        actions={
          <button
            type="button"
            onClick={() => setShowSeedConfirm(true)}
            disabled={isSeeding}
            className="btn-secondary h-10 text-xs tabular-nums"
          >
            <Sparkles size={15} className="text-indigo-500" />
            {isSeeding ? "Seeding Month..." : `Seed Demo Data (${selectedMonth})`}
          </button>
        }
      />

      <div className="surface-card p-5 md:p-6 space-y-6">
        <div className="bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-900/50 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-lg bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 flex items-center justify-center shrink-0">
              <ShieldAlert size={20} />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Monthly Register Exporter &amp; Defaulter Scan
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 max-w-xl leading-relaxed">
                Generates A4 landscape physical-format registers with boys/girls daily tallies, or notifies students falling below 75% attendance.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-4">
          <div className="w-full sm:w-56">
            <label htmlFor="report-month-input" className="flex items-center gap-1.5 card-label mb-1.5">
              <Calendar size={12} /> Target Month
            </label>
            <input
              id="report-month-input"
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="control-input tabular-nums"
            />
          </div>

          <div className="flex flex-wrap gap-2.5 flex-1">
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowGenerateMenu((v) => !v)}
                disabled={isExportingPDF || isExportingExcel}
                className="btn-secondary h-10 text-xs"
              >
                {isExportingPDF || isExportingExcel ? (
                  "Processing..."
                ) : (
                  <>
                    Export Register <ChevronDown size={15} />
                  </>
                )}
              </button>

              {showGenerateMenu && (
                <div className="absolute top-full left-0 mt-1.5 w-56 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg p-1.5 z-50 animate-in fade-in">
                  <button
                    type="button"
                    onClick={exportPDF}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-700 dark:text-rose-300 rounded-lg font-medium text-xs transition-colors text-left"
                  >
                    <FileText size={15} /> Official PDF Register
                  </button>
                  <button
                    type="button"
                    onClick={exportExcel}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 rounded-lg font-medium text-xs transition-colors text-left"
                  >
                    <FileSpreadsheet size={15} /> Excel Spreadsheet (.xlsx)
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={runAlertScan}
              disabled={isAlerting}
              className="h-10 px-4 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
            >
              {isAlerting ? (
                "Scanning..."
              ) : (
                <>
                  <AlertTriangle size={15} /> Run Defaulter Alert Scan (&lt;75%)
                </>
              )}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="surface-subtle p-3.5 rounded-lg flex items-start gap-2.5">
            <CheckCircle2 size={15} className="text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            <div className="text-xs">
              <p className="font-semibold text-slate-900 dark:text-white">Physical Replica Format</p>
              <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                Includes GR No., Roll, DOB, Age, and daily P/A markers.
              </p>
            </div>
          </div>
          <div className="surface-subtle p-3.5 rounded-lg flex items-start gap-2.5">
            <CheckCircle2 size={15} className="text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
            <div className="text-xs">
              <p className="font-semibold text-slate-900 dark:text-white">Daily Gender Tallies</p>
              <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                Automated footer tallies for Boys &amp; Girls present/absent.
              </p>
            </div>
          </div>
          <div className="surface-subtle p-3.5 rounded-lg flex items-start gap-2.5">
            <AlertTriangle size={15} className="text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="text-xs">
              <p className="font-semibold text-slate-900 dark:text-white">75% Threshold Alerts</p>
              <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                Flags low-attendance students directly on their dashboard.
              </p>
            </div>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={showSeedConfirm}
        title="Generate Demo Attendance?"
        description={`Populate sample monthly attendance records for ${targetClass} (${selectedMonth}) for all missing working days?`}
        confirmLabel="Seed Month"
        tone="indigo"
        onConfirm={seedDemoData}
        onCancel={() => setShowSeedConfirm(false)}
      />
    </div>
  );
}
