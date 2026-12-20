Attribute VB_Name = "MirrorCallRows"
' ============================================================
' Copies ONLY rows tagged "Call" (Name, Phone, Due Date) from the
' main sheet into Mirror.xlsx, every time the main file is saved.
' Nothing else from the main sheet leaves the file.
'
' SETTINGS: change these to match the real sheet's columns.
' ============================================================
Option Explicit

Private Const SOURCE_SHEET As String = "Patients"   ' tab name in the main file
Private Const HEADER_ROW As Long = 1
Private Const COL_NAME As Long = 2                  ' B
Private Const COL_PHONE As Long = 4                 ' D
Private Const COL_DUE As Long = 10                  ' J
Private Const COL_CALL As Long = 11                 ' K  (Call / No call)
Private Const MIRROR_NAME As String = "Mirror.xlsx" ' sits in the same folder as the main file
' If the main file is on OneDrive and the mirror can't be found, put the
' full local path here, e.g. "C:\Users\Pharmacy\OneDrive\Nutricia\Mirror.xlsx"
Private Const MIRROR_FULL_PATH As String = ""

Public Sub UpdateMirror()
    Dim src As Worksheet, mirrorWb As Workbook, m As Worksheet, info As Worksheet
    Dim lastRow As Long, r As Long, outRow As Long, path As String, openedHere As Boolean
    Dim data As Variant, outArr() As Variant, n As Long

    On Error GoTo Fail
    Set src = ThisWorkbook.Worksheets(SOURCE_SHEET)
    path = MirrorPath()

    lastRow = src.Cells(src.Rows.Count, COL_NAME).End(xlUp).Row
    If lastRow <= HEADER_ROW Then Exit Sub

    ' Read the used block once (fast, and doesn't depend on filters or sorting).
    data = src.Range(src.Cells(HEADER_ROW + 1, 1), src.Cells(lastRow, COL_CALL)).Value
    ReDim outArr(1 To UBound(data, 1), 1 To 3)
    For r = 1 To UBound(data, 1)
        If LCase(Trim(CStr(data(r, COL_CALL)))) = "call" Then
            n = n + 1
            outArr(n, 1) = data(r, COL_NAME)
            outArr(n, 2) = "'" & CStr(data(r, COL_PHONE))   ' keep leading 0 as text
            outArr(n, 3) = data(r, COL_DUE)
        End If
    Next r

    Application.ScreenUpdating = False
    Application.EnableEvents = False

    Set mirrorWb = GetOpenWorkbook(MIRROR_NAME)
    If mirrorWb Is Nothing Then
        If Dir(path) = "" Then
            Set mirrorWb = Workbooks.Add
            mirrorWb.Worksheets(1).Name = "Mirror"
            mirrorWb.Worksheets.Add(After:=mirrorWb.Worksheets(1)).Name = "Info"
            mirrorWb.SaveAs Filename:=path, FileFormat:=51  ' 51 = .xlsx
        Else
            Set mirrorWb = Workbooks.Open(Filename:=path, UpdateLinks:=0)
        End If
        openedHere = True
    End If

    Set m = mirrorWb.Worksheets("Mirror")
    m.Cells.Clear
    m.Range("A1:C1").Value = Array("Name", "Phone", "DueDate")
    m.Range("A1:C1").Font.Bold = True
    If n > 0 Then
        m.Range("A2").Resize(n, 3).Value = TrimRows(outArr, n)
        m.Range("C2").Resize(n, 1).NumberFormat = "dd/mm/yyyy"
    End If

    Set info = mirrorWb.Worksheets("Info")
    info.Range("A1").Value = "Last updated"
    info.Range("B1").Value = Now
    info.Range("B1").NumberFormat = "dd/mm/yyyy hh:mm"
    info.Range("A2").Value = "Rows copied"
    info.Range("B2").Value = n

    mirrorWb.Save
    If openedHere Then mirrorWb.Close SaveChanges:=False

Done:
    Application.EnableEvents = True
    Application.ScreenUpdating = True
    Exit Sub
Fail:
    Application.EnableEvents = True
    Application.ScreenUpdating = True
    MsgBox "Reminder list NOT updated: " & Err.Description & vbCrLf & _
           "Mirror path tried: " & path, vbExclamation, "Nutricia reminders"
End Sub

Private Function TrimRows(arr As Variant, n As Long) As Variant
    Dim out() As Variant, r As Long, c As Long
    ReDim out(1 To n, 1 To 3)
    For r = 1 To n
        For c = 1 To 3
            out(r, c) = arr(r, c)
        Next c
    Next r
    TrimRows = out
End Function

Private Function GetOpenWorkbook(nm As String) As Workbook
    Dim wb As Workbook
    For Each wb In Application.Workbooks
        If LCase(wb.Name) = LCase(nm) Then Set GetOpenWorkbook = wb: Exit Function
    Next wb
End Function

' OneDrive makes ThisWorkbook.Path an https:// address, which can't be opened
' as a file. Fall back to the local OneDrive folder in that case.
Private Function MirrorPath() As String
    Dim p As String, sep As String, root As String, parts As Variant, i As Long, tail As String
    If MIRROR_FULL_PATH <> "" Then MirrorPath = MIRROR_FULL_PATH: Exit Function
    sep = Application.PathSeparator
    p = ThisWorkbook.Path
    If LCase(Left(p, 4)) <> "http" Then MirrorPath = p & sep & MIRROR_NAME: Exit Function

    root = Environ("OneDriveCommercial")
    If root = "" Then root = Environ("OneDrive")
    If root = "" Then Err.Raise vbObjectError + 1, , "File is on OneDrive. Set MIRROR_FULL_PATH in the macro."
    ' Personal: https://d.docs.live.net/<id>/<folders>   Business: https://<x>-my.sharepoint.com/personal/<user>/Documents/<folders>
    parts = Split(p, "/")
    If InStr(1, p, "sharepoint.com", vbTextCompare) > 0 Then
        For i = 6 To UBound(parts): tail = tail & sep & parts(i): Next i
    Else
        For i = 4 To UBound(parts): tail = tail & sep & parts(i): Next i
    End If
    MirrorPath = root & tail & sep & MIRROR_NAME
End Function
