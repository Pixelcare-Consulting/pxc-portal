--* Get sales quotation header by docEntry
CREATE OR ALTER FUNCTION dbo.fn_get_sales_quotation_header(@p_doc_entry INT)
RETURNS TABLE
AS
RETURN
(
    SELECT      T0.DocEntry,
                T0.DocNum,
                CONCAT(T6.SeriesName, '-', T0.DocNum)            AS DocNumDisplay,
                T0.DocType,                                      --* I = Item, S = Service
                T0.CardCode,
                T0.CardName,
                T0.NumAtCard,
                T0.DocDate,
                T0.DocDueDate,
                T0.TaxDate,
                T1.Phone1,
                T1.Fax,
                T2.PymntGroup                                    AS PaymentTerms,
                T3.[Name]                                        AS ContactPerson,
                T3.Position                                      AS ContactTitle,
                CONCAT(T4.Street,
                       ' ' + NULLIF(T4.[Block], ''),
                       ' ' + NULLIF(T4.City, ''),
                       ' ' + NULLIF(T4.[State], ''),
                       ', ' + NULLIF(T5.[Name], ''),
                       ' ' + NULLIF(T4.ZipCode, ''))             AS CustomerAddress,

                --* Totals in document currency
                T0.DocCur,
                CASE WHEN T0.DocCur = T7.MainCurncy
                     THEN T0.DiscSum  ELSE T0.DiscSumFC  END     AS DiscountAmount,
                CASE WHEN T0.DocCur = T7.MainCurncy
                     THEN T0.VatSum   ELSE T0.VatSumFC   END     AS VatAmount,
                CASE WHEN T0.DocCur = T7.MainCurncy
                     THEN T0.DocTotal ELSE T0.DocTotalFC END     AS GrandTotal,

                CAST(T0.Comments           AS NVARCHAR(MAX))     AS Comments,
                CAST(T0.U_TC_Payment       AS NVARCHAR(MAX))     AS Payment,
                CAST(T0.U_TC_Delivery      AS NVARCHAR(MAX))     AS Delivery,
                CAST(T0.U_TC_Validity      AS NVARCHAR(MAX))     AS Validity,
                CAST(T0.U_TC_ImplemService AS NVARCHAR(MAX))     AS ImplementationServices,
                CAST(T0.U_TC_Remarks       AS NVARCHAR(MAX))     AS Remarks,
                CAST(T0.U_TC_Assumptions   AS NVARCHAR(MAX))     AS Assumptions
    FROM        OQUT T0
    INNER JOIN  OCRD T1 ON T1.CardCode = T0.CardCode
    LEFT JOIN   OCTG T2 ON T2.GroupNum = T0.GroupNum
    LEFT JOIN   OCPR T3 ON T3.CardCode = T0.CardCode
                       AND T3.CntctCode = T0.CntctCode
    LEFT JOIN   CRD1 T4 ON T4.CardCode = T0.CardCode
                       AND T4.[Address] = T0.PayToCode
                       AND T4.AdresType = 'B'                    --* bill-to only
    LEFT JOIN   OCRY T5 ON T5.Code = T4.Country
    LEFT JOIN   NNM1 T6 ON T6.Series = T0.Series
                       AND T6.ObjectCode = T0.ObjType
    CROSS JOIN  OADM T7
    WHERE       T0.DocEntry = @p_doc_entry
)


--* sample query execution
SELECT * FROM dbo.fn_get_sales_quotation_header(12);