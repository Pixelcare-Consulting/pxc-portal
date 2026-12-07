--* Get sales quotation line items (item, service, text) by docEntry
CREATE OR ALTER FUNCTION dbo.fn_get_sales_quotation_line_items(@p_doc_entry INT)
RETURNS TABLE
AS
RETURN
(
    --* Item and service lines
    SELECT      T0.DocEntry,
                T0.DocType,
                CAST('LINE' AS VARCHAR(4))                       AS RowType,
                T1.LineNum,
                ROW_NUMBER() OVER (ORDER BY T1.VisOrder)         AS ItemNo,
                T1.VisOrder                                      AS SortOrder,
                0                                                AS SubOrder,
                T1.ItemCode,                                     --* NULL for service
                T1.AcctCode,
                --* title: item details text, falls back to the description
                REPLACE(REPLACE(CAST(ISNULL(NULLIF(CAST(T1.[Text] AS NVARCHAR(MAX)), ''), T1.Dscription) AS NVARCHAR(MAX)), CHAR(13) + CHAR(10), CHAR(13)),
                        CHAR(13), CHAR(13) + CHAR(10)) AS Description,
                --* text lines under this item, merged in order
                STUFF((SELECT   CHAR(13) + CHAR(10)
                                + REPLACE(REPLACE(CAST(T4.LineText AS NVARCHAR(MAX)), CHAR(13) + CHAR(10), CHAR(13)),
                                          CHAR(13), CHAR(13) + CHAR(10))
                       FROM     QUT10 T4
                       WHERE    T4.DocEntry = T1.DocEntry
                       AND      T4.AftLineNum = T1.LineNum
                       ORDER BY T4.LineSeq
                       FOR XML PATH(''), TYPE).value('.', 'NVARCHAR(MAX)'), 1, 2, '') AS ItemDetails,
                T1.VatGroup                                      AS TaxCode,
                T1.UomCode,
                T1.unitMsr                                       AS UnitMeasure,
                --* Service lines normally have no quantity: show 1 x line amount
                CASE WHEN T0.DocType = 'S' AND ISNULL(T1.Quantity, 0) = 0
                     THEN 1 ELSE T1.Quantity END                 AS Quantity,
                CASE WHEN T0.DocType = 'S'
                     THEN T3.Amount / ISNULL(NULLIF(T1.Quantity, 0), 1)
                     ELSE T1.Price END                           AS UnitPrice,
                T3.Amount,                                       --* before VAT
                T3.GrossAmount                                   --* with VAT
    FROM        OQUT T0
    INNER JOIN  QUT1 T1 ON T1.DocEntry = T0.DocEntry
    CROSS JOIN  OADM T2
    CROSS APPLY (
                    SELECT  CASE WHEN T0.DocCur = T2.MainCurncy
                                 THEN T1.LineTotal ELSE T1.TotalFrgn END AS Amount,
                            CASE WHEN T0.DocCur = T2.MainCurncy
                                 THEN T1.GTotal    ELSE T1.GTotalFC  END AS GrossAmount
                ) T3
    WHERE       T0.DocEntry = @p_doc_entry

    UNION ALL

    --* Free text lines (QUT10)
    SELECT      T0.DocEntry,
                T0.DocType,
                CAST('TEXT' AS VARCHAR(4)),
                T1.AftLineNum,
                NULL,                                            --* ItemNo
                ISNULL(T2.VisOrder, -1),                         --* -1 = above first line
                T1.LineSeq + 1,
                NULL,                                            --* ItemCode
                NULL,                                            --* AcctCode
                CAST(NULL AS NVARCHAR(MAX)),                     --* Description
                REPLACE(REPLACE(CAST(T1.LineText AS NVARCHAR(MAX)), CHAR(13) + CHAR(10), CHAR(13)),
                        CHAR(13), CHAR(13) + CHAR(10)),  --* ItemDetails
                NULL, NULL, NULL,                                --* TaxCode, UoM
                NULL, NULL, NULL, NULL                           --* Qty, price, amounts
    FROM        OQUT T0
    INNER JOIN  QUT10 T1 ON T1.DocEntry = T0.DocEntry
    LEFT JOIN   QUT1  T2 ON T2.DocEntry = T1.DocEntry
                        AND T2.LineNum  = T1.AftLineNum
    WHERE       T0.DocEntry = @p_doc_entry
    AND         T2.LineNum IS NULL                               --* only text not under any item
)

--* sample query execution
SELECT * FROM dbo.fn_get_sales_quotation_line_items(30) ORDER BY SortOrder, SubOrder;