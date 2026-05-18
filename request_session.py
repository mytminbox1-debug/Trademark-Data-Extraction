import requests,html
import re,os
from datetime import datetime
import json
import pandas as pd
import base64
import time
from parsel import Selector
from Crypto.PublicKey import RSA
from Crypto.Cipher import PKCS1_v1_5

from dotenv import load_dotenv
import os

# Load .env file
load_dotenv()

# Access variables
output_excel_file_name = os.getenv("output_excel_file_name")
output_json_file_name=os.getenv("output_json_file_name")

# ---- CONFIG ----
BASE = "https://tmrsearch.ipindia.gov.in/estatus"

cookies_created_at=None

session = requests.Session()

headers = {
    'Accept': '*/*',
    'Content-Type': 'application/json',
    'Origin': 'https://tmrsearch.ipindia.gov.in',
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
}

folder_path = os.path.join(os.getcwd(), rf"Output")
os.makedirs(folder_path, exist_ok=True)

output_json_file_path = os.path.join(folder_path, output_json_file_name)
input_excel_file_path = os.path.join(folder_path, output_excel_file_name)

# ---- LOGIN COOKIES ----

cookies_expire_time = 25 * 60
from extract_cookies import login


def load_or_refresh_cookies(session):
    cookies_file = "cookies.json"

    try:
        if os.path.exists(cookies_file):
            with open(cookies_file, "r", encoding="utf-8") as fp:
                data_dic = json.load(fp)

            cookies_created_at = data_dic.get("created_at", 0)
            old_cookies = data_dic.get("cookies", {})

            is_expired = time.time() - cookies_created_at > cookies_expire_time

            if not is_expired:
                session.cookies.update(old_cookies)
                return old_cookies
            else:
                print("Cookies expired. Refreshing...")

                new_cookies = login()

                # if login() returns waiting seconds
                if isinstance(new_cookies, int) or isinstance(new_cookies, float):
                    time.sleep(new_cookies)
                    new_cookies = login()

                # save new cookies
                data = {
                    "created_at": time.time(),
                    "cookies": new_cookies
                }

                with open(cookies_file, "w", encoding="utf-8") as fp:
                    json.dump(data, fp, indent=4)

                session.cookies.clear()
                session.cookies.update(new_cookies)

                return new_cookies


        else:
            print("cookies.json not found. Creating new cookies...")

        # refresh cookies
            new_cookies = login()

            # if login() returns waiting seconds
            if isinstance(new_cookies, int) or isinstance(new_cookies, float):
                time.sleep(new_cookies)
                new_cookies = login()

            # save new cookies
            data = {
                "created_at": time.time(),
                "cookies": new_cookies
            }

            with open(cookies_file, "w", encoding="utf-8") as fp:
                json.dump(data, fp, indent=4)

            session.cookies.clear()
            session.cookies.update(new_cookies)

            return new_cookies

    except Exception as e:
        print("Issue found inside cookies handling:", e)

        # fallback: create fresh cookies
        new_cookies = login()
        session.cookies.clear()
        session.cookies.update(new_cookies)
        return new_cookies







# ---- RSA ENCRYPT ----
def rsa_encrypt(text, public_key):
    try:
        # print(rf"encrypt text...")
        load_or_refresh_cookies(session)
        key = RSA.import_key(public_key)
        cipher = PKCS1_v1_5.new(key)
        return base64.b64encode(cipher.encrypt(str(text).encode())).decode()
    except Exception as e:
        print(rf"Issue found when encrypt data : {e}")


# ---- STEP 1: LOAD PAGE & GET TOKEN ----
def get_token():
    try:
        # print(rf"Generating token...")
        load_or_refresh_cookies(session)
        url = f"{BASE}/TradeMarkApplication/ViewRegistered"
        res = session.get(url, headers=headers)

        token = re.search(
            r'name="AntiforgeryToken".*?value="(.*?)"', res.text
        )

        if not token:
            raise Exception("Token not found")

        return token.group(1)
    except Exception as e:
        print(rf"Issue getting inside token generation : {e}")


# ---- STEP 2: CAPTCHA ----
def solve_captcha(token):
    try:
        # print(rf"solve captcha...")
        load_or_refresh_cookies(session)
        url = f"{BASE}/TradeMarkApplication/GetCaptcha"

        res = session.get(url, headers=headers)
        data = res.json()

        captcha_json = data

        question = captcha_json["question"]
        captcha_answer = None
        choose_number = re.findall(r"\d+", question)
        # Example: "Evaluate the Expression : 1 + 2 = ?"
        nums = list(map(int, re.findall(r"\d+", question)))
        if "+" in question:
            captcha_answer = str(nums[0] + nums[1])
        elif "-" in question:
            captcha_answer = str(nums[0] - nums[1])
        elif "*" in question or "x" in question.lower():
            captcha_answer = str(nums[0] * nums[1])

        elif "first" in question:
            captcha_answer = choose_number[0]

        elif "second" in question:
            captcha_answer = choose_number[1]

        elif "third" in question:
            captcha_answer = choose_number[2]

        elif "fourth" in question:
            captcha_answer = choose_number[3]

        elif "last" in question:
            captcha_answer = choose_number[-1]

        return captcha_answer
    except Exception as e:
        print(rf"issue occur during captcha solving : {e}")


# ---- STEP 3: GET PUBLIC KEY ----
def get_public_key():
    try:
        # print(rf"generate public key...")
        load_or_refresh_cookies(session)
        url = f"{BASE}/Crypto/GetPublicKey"
        res = session.get(url, headers=headers)
        return res.text.strip()
    except Exception as e:
        print(rf"Issue found when generating public key : {e}")


# ---- STEP 4: VALIDATE CAPTCHA ----
def validate_captcha(answer, public_key):
    try:
        # print(rf"validate captcha...")
        load_or_refresh_cookies(session)
        encrypted = rsa_encrypt(answer, public_key)

        url = f"{BASE}/TradeMarkApplication/ValidateCaptchaAjax"

        payload = {"encryptedData": encrypted}

        res = session.post(url, headers=headers, json=payload)

        if not res.json().get("success"):
            raise Exception("Captcha failed")
    except Exception as e:
        pass


# ---- STEP 5: STORE APPLICATION ----
def store_application(app_no, public_key):
    try:
        load_or_refresh_cookies(session)
        encrypted = rsa_encrypt(app_no, public_key)

        url = f"{BASE}/TradeMarkApplication/StoreSessionDataEncrypted"

        res = session.post(url, headers=headers, json={"encryptedData": encrypted})

        if not res.json().get("success"):
            raise Exception("Store failed")
    except Exception as e:
        print(rf"Issue Found when storing session : {e}")


# ---- STEP 6: TRACK CLICK ----
def track_click():

    try:
        load_or_refresh_cookies(session)
        url = f"{BASE}/Home/TrackClick"
        res = session.post(url, headers=headers, json={})

        if not res.json().get("success"):
            raise Exception("TrackClick failed")
    except Exception as e:
        pass


# ---- STEP 7: SUBMIT FORM ----
def submit_form(token, captcha_answer):

    try:
        # print(rf"Submit form...")
        load_or_refresh_cookies(session)
        url = f"{BASE}/TradeMarkApplication/ViewRegistration"

        form_data = {
            "CaptchModel.CaptchaAnswer": captcha_answer,
            "__Invariant": "CaptchModel.CaptchaAnswer",
            "AntiforgeryToken": token
        }

        headers_form = headers.copy()
        headers_form["Content-Type"] = "application/x-www-form-urlencoded"

        session.post(url, headers=headers_form, data=form_data)
    except Exception as e:
        print(rf"Issue Found when submit form : {e}")


# ---- STEP 8: FINAL DATA ----
def get_result(app_no):
    load_or_refresh_cookies(session)
    url = f"{BASE}/RegisteredTM"

    res = session.get(url, headers=headers)

    sel = Selector(res.text)

    token=match = re.findall(r'onclick="Documents\([\'"]([^\'"]+)[\'"]\)"', res.text)
    data = {
        "Application Number": sel.xpath(
            '//div[@class="table-responsive"]//table[contains(@class,"nav-justified")]//tr[2]//td[1]//a/text()').get("").strip(),
        "Applicant Name": sel.xpath(
            '//div[@class="table-responsive"]//table[contains(@class,"nav-justified")]//tr[2]//td[10]//text()').get("").strip(),
        "status": sel.xpath(
            '//table[@class="nav-justified"]//*[contains(text(),"Status")]//following::*//text()').get("").strip(),
        "Filing Date": sel.xpath(
            '//div[@class="table-responsive"]//table[contains(@class,"nav-justified")]//tr[2]//td[2]//text()').get(
            "").strip(),
        # "Document links": response.xpath("//th[contains(text(),'Proprietor Name')]/ancestor::tr/following-sibling::tr[1]/td[10]/text()").get("").strip(),
    }

    document_dic=extract_document(token,app_no)

    if data['Application Number']=='0':
        data['Application Number']=app_no

    data['Document Info']=document_dic

    return data


# ---- STEP 9: Extract Document ----

def extract_document(token,app_no):
    try:
        # print(rf"Submit form...")
        load_or_refresh_cookies(session)
        url = f"{BASE}/RegisteredTM/GetDocumentsDetails"

        data = {
            'token': html.unescape(token[0])
        }
        headers_form ={
    'Accept': '*/*',
    'Accept-Language': 'en-US,en;q=0.9,hi;q=0.8,it;q=0.7',
    'Connection': 'keep-alive',
    'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
    'Origin': 'https://tmrsearch.ipindia.gov.in',
    'Sec-Fetch-Dest': 'empty',
    'Sec-Fetch-Mode': 'cors',
    'Sec-Fetch-Site': 'same-origin',
    'Tab-Token': '934a7f37-b4c0-417b-817c-a4af03895277',
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/147.0.0.0 Safari/537.36',
    'X-Requested-With': 'XMLHttpRequest',
    'sec-ch-ua': '"Google Chrome";v="147", "Not.A/Brand";v="8", "Chromium";v="147"',
    'sec-ch-ua-mobile': '?0',
    'sec-ch-ua-platform': '"Windows"',
    # 'Cookie': 'AntiforgeryToken=CfDJ8Jn7M8tGUDlCiN4G9_6u3pNNK8MrMs_wJckGgnj122PJDKc7XPCB5Kzcn_QbSUkNguadTVF41P7MqmFwXgOG42exVDxbPnPqhghDz12qLyYO8j2lsEwB4j_M9llD1g23w_beH0tkwmLA3el-MlSrIXo; .AspNetCore.Cookies=CfDJ8Jn7M8tGUDlCiN4G9_6u3pN1oqAvQ85N4C94HpeGDw9gvl36GG-n69ZYFEbGvTXY0u406r0eoO-6PiKYUE5gj2i6DkM5hb-INKwXdlQP9shbHCBC-jh8jBosFgy4qa-41ibLQ3w7GF-riInsxW_4PwFmwjeWa9pJhzGoXDX3EJZDbHW37AMB_94fjWlbqH0_rbXt1NUMumMOk3ywmpI4VcDC_vPQUXSUnMpWMr1txxWRH27oYpXuMYX2Ux83_4viI99v1idkaH5R5BWtU0Dt9kvazV4EcX_TPN-UDfNcjjuL_xKcIJfcuYflKfdHf2WpZ_y97kDuOu9gnG5sMDrPScnHnlw6_c1lK7BmDLBZWoJe1mMfgnuJTM30kX0JvRzhdKoUIMGKSQ6WLXh6FFDBbKU_pKVuwvi16Lg8pVWMcP8y; ASP.NET_SessionId=fp5q0fzi2nkkrdfwaidf2vbl; _ga=GA1.1.1125809209.1777975590; _ga_HLZ7ECRMLJ=GS2.1.s1777975589$o1$g0$t1777975597$j52$l0$h0; .AspNetCore.Session=CfDJ8Jn7M8tGUDlCiN4G9%2F6u3pOIUWZVle53lYasJYNNM%2BjxWwnMQ4h%2BbN3kmxMSbXZJZvFvSIYWFEoNykeRy8Oyka1%2FmqA6C8yaYEPH5upLTsmIdTHMLOOxFNI3LUggWtxHEJEQ%2BC24XDFX5t%2Bgsgm625bsAhc1U5byHm4qoySMHeGZ; TabToken=934a7f37-b4c0-417b-817c-a4af03895277; _ga_3RKRV9XVV3=GS2.1.s1777984127$o2$g1$t1777985794$j60$l0$h0',
}

        res=session.post(url, headers=headers_form, data=data,timeout=30)

        if res.status_code==200:
            sel = Selector(res.text)

            all_rows=sel.xpath('//table[@class="document-table"]//tr').getall()

            document_dic=[]

            for row_no,row in enumerate(all_rows):
                if row_no==0:
                    continue
                row_sel=Selector(row)
                name=row_sel.xpath('.//td[2]//text()').get().strip()
                filename=name
                document_date=row_sel.xpath('.//td[3]//text()').get().strip()
                link_=row_sel.xpath('.//td[4]//a/@href').get().strip()

                document_res = session.get(rf"https://tmrsearch.ipindia.gov.in/estatus/{link_}",stream=True, headers=headers)

                if document_res.status_code==200:
                    content_type = res.headers.get("Content-Type", "")


                    filename += ".pdf"

                    document_dic.append({"FileName":name,"Timestamp":document_date,"Type":content_type.split(';')[0]})
                    document_download_path=os.path.join(os.getcwd(),rf"data/{app_no}/documents/")

                    os.makedirs(document_download_path,exist_ok=True)

                    file_path=os.path.join(document_download_path,filename)

                    with open(file_path, "wb") as fp:
                        fp.write(document_res.content)




            return document_dic





    except Exception as e:
        print(rf"Issue Found when Extract Document : {e}")






def save_data():
    with open(output_json_file_path,"w",encoding='utf-8')as fp:
        json.dump(all_data,fp,ensure_ascii=False,indent=4)

    dic_df=pd.DataFrame(all_data)

    dic_df.to_excel(rf"Trade_Mark_Details.xlsx", index=False)

    df.to_excel(input_excel_file_path, index=False,engine='openpyxl')

    print(rf"File generated successfully...")


# ---- MAIN FLOW ----
def run(app_no,index,all_data,df):
    load_or_refresh_cookies(session)
    token = get_token()
    captcha = solve_captcha(token)
    public_key = get_public_key()

    validate_captcha(captcha, public_key)
    store_application(app_no, public_key)
    track_click()
    submit_form(token, captcha)

    result = get_result(app_no)

    df.loc[index, "status"] = "Done"

    all_data.append(result)
    now = datetime.now()
    print(rf"{now.strftime("%Y-%m-%d %H:%M:%S")} {result}")

    save_data()


# ---- RUN ----
if __name__ == "__main__":

    try:
        df = pd.read_excel(input_excel_file_path)
        df.drop_duplicates(inplace=True)

        if "status" not in df.columns:
            df["status"] = ""

    except:
        print(rf"Issue found on input file loading...")

    # read output File
    try:
        if os.path.exists(output_json_file_path):
            with open(output_json_file_path, "r", encoding='utf-8') as fp:
                all_data = json.load(fp)
        else:
            all_data = []
    except:
        print(rf"Issue found on output file loading...")
    is_save_file=False
    for index, row in df.iterrows():

        if row['status'] != 'Done':
            app_no = row["trademark Numbers"]

            run(app_no, index, all_data, df)




